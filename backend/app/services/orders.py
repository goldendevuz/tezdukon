from dataclasses import dataclass
from datetime import UTC, datetime
from decimal import Decimal
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import (
    TRANSITIONS,
    MovementKind,
    Order,
    OrderChannel,
    OrderItem,
    OrderStatus,
    PaymentMethod,
    Product,
    StockLevel,
    Tenant,
)
from app.services import inventory


class OrderError(Exception):
    def __init__(self, code: str, detail: str = ""):
        self.code = code
        super().__init__(detail or code)


@dataclass
class LineIn:
    product_id: UUID
    qty: Decimal


async def create_order(
    session: AsyncSession,
    tenant: Tenant,
    lines: list[LineIn],
    *,
    customer_id: UUID | None,
    contact_name: str,
    contact_phone: str,
    address: str,
    payment_method: PaymentMethod,
    channel: OrderChannel,
    comment: str | None = None,
    latitude: Decimal | None = None,
    longitude: Decimal | None = None,
) -> Order:
    if not lines:
        raise OrderError("empty_cart")
    if payment_method == PaymentMethod.CASH and tenant.cash_disabled:
        raise OrderError("cash_unavailable")
    if payment_method == PaymentMethod.ONLINE and (
        channel != OrderChannel.MINIAPP or not tenant.online_payment
    ):
        raise OrderError("online_unavailable")

    ids = {line.product_id for line in lines}
    products = {
        p.id: p
        for p in await session.scalars(
            select(Product).where(
                Product.tenant_id == tenant.id,
                Product.id.in_(ids),
                Product.is_active.is_(True),
            )
        )
    }
    # Omborda qolgan miqdordan ko'p buyurtma qabul qilinmaydi (qoldig'i yozilgan mahsulotlar uchun)
    wh = await inventory.default_warehouse(session, tenant.id)
    levels = {
        pid: qty
        for pid, qty in await session.execute(
            select(StockLevel.product_id, StockLevel.qty).where(
                StockLevel.warehouse_id == wh.id, StockLevel.product_id.in_(ids)
            )
        )
    }
    items: list[OrderItem] = []
    for line in lines:
        p = products.get(line.product_id)
        if p is None or p.price <= 0:
            raise OrderError("product_unavailable", str(line.product_id))
        if line.product_id in levels and line.qty > levels[line.product_id]:
            raise OrderError("insufficient_stock", p.name_ru)
        if line.qty <= 0:
            raise OrderError("bad_qty", str(line.product_id))
        total = int((p.price * line.qty).to_integral_value())
        items.append(
            OrderItem(
                product_id=p.id,
                name=p.name_ru,
                unit_price=p.price,
                qty=line.qty,
                line_total=total,
            )
        )

    subtotal = sum(i.line_total for i in items)
    if subtotal < tenant.min_order_total:
        raise OrderError("below_min_total")

    # Tenant qatorini qulflab, buyurtma raqamini ketma-ket beramiz
    await session.execute(select(Tenant.id).where(Tenant.id == tenant.id).with_for_update())
    last = await session.scalar(
        select(func.coalesce(func.max(Order.number), 0)).where(Order.tenant_id == tenant.id)
    )

    order = Order(
        tenant_id=tenant.id,
        number=(last or 0) + 1,
        customer_id=customer_id,
        channel=channel,
        payment_method=payment_method,
        contact_name=contact_name,
        contact_phone=contact_phone,
        address=address,
        comment=comment,
        latitude=latitude,
        longitude=longitude,
        subtotal=subtotal,
        delivery_fee=tenant.order_delivery_fee,
        total=subtotal + tenant.order_delivery_fee,
        items=items,
    )
    session.add(order)
    await session.flush()
    return order


async def change_status(
    session: AsyncSession,
    tenant: Tenant,
    order: Order,
    new_status: OrderStatus,
    *,
    user_id: UUID | None,
    occurred_at: datetime | None = None,
) -> Order:
    """
    Holatni o'zgartiradi. Tasdiqlashda mahsulot ombordan chiqariladi; tasdiqlangan
    buyurtma bekor qilinsa, qaytariladi.
    """
    if new_status not in TRANSITIONS[order.status]:
        raise OrderError("bad_transition", f"{order.status} -> {new_status}")

    was_deducted = order.status in (OrderStatus.CONFIRMED, OrderStatus.DELIVERING)
    now = occurred_at or datetime.now(UTC)

    if new_status == OrderStatus.CONFIRMED:
        wh = await inventory.default_warehouse(session, tenant.id)
        order.warehouse_id = wh.id
        for item in order.items:
            if item.product_id is None:
                continue
            try:
                await inventory.apply_movement(
                    session,
                    tenant,
                    warehouse_id=wh.id,
                    product_id=item.product_id,
                    kind=MovementKind.SALE,
                    qty=-item.qty,
                    order_id=order.id,
                    user_id=user_id,
                    occurred_at=occurred_at,
                )
            except inventory.InsufficientStock as e:
                raise OrderError("insufficient_stock", item.name) from e
        order.confirmed_at = now

    elif new_status == OrderStatus.CANCELLED and was_deducted and order.warehouse_id:
        for item in order.items:
            if item.product_id is None:
                continue
            await inventory.apply_movement(
                session,
                tenant,
                warehouse_id=order.warehouse_id,
                product_id=item.product_id,
                kind=MovementKind.RETURN,
                qty=item.qty,
                order_id=order.id,
                note="Buyurtma bekor qilindi",
                user_id=user_id,
                occurred_at=occurred_at,
            )

    elif new_status == OrderStatus.DELIVERED:
        order.delivered_at = now

    order.status = new_status
    return order
