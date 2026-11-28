"""Ombor qoldig'ini o'zgartiradigan yagona joy — boshqa kod StockLevel'ni to'g'ridan-to'g'ri yozmaydi."""

from datetime import date, datetime
from decimal import Decimal
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import MovementKind, StockLevel, StockMovement, Tenant, Warehouse


class InsufficientStock(Exception):
    def __init__(self, product_id: UUID, available: Decimal, requested: Decimal):
        self.product_id = product_id
        self.available = available
        self.requested = requested
        super().__init__(f"product {product_id}: {available} < {requested}")


async def default_warehouse(session: AsyncSession, tenant_id: UUID) -> Warehouse:
    wh = await session.scalar(
        select(Warehouse)
        .where(Warehouse.tenant_id == tenant_id)
        .order_by(Warehouse.is_default.desc(), Warehouse.id)
        .limit(1)
    )
    if wh is None:
        wh = Warehouse(tenant_id=tenant_id, name="Asosiy ombor", is_default=True)
        session.add(wh)
        await session.flush()
    return wh


async def ensure_level(
    session: AsyncSession, tenant: Tenant, *, warehouse_id: UUID, product_id: UUID
) -> None:
    """Qoldiq qatorini yaratadi (0 bilan). Mahsulot «sanalgan» hisoblanishi uchun, harakatsiz."""
    await session.execute(
        insert(StockLevel)
        .values(tenant_id=tenant.id, warehouse_id=warehouse_id, product_id=product_id, qty=0)
        .on_conflict_do_nothing(index_elements=["warehouse_id", "product_id"])
    )


async def apply_movement(
    session: AsyncSession,
    tenant: Tenant,
    *,
    warehouse_id: UUID,
    product_id: UUID,
    kind: MovementKind,
    qty: Decimal,
    order_id: UUID | None = None,
    unit_cost: int | None = None,
    expires_on: date | None = None,
    note: str | None = None,
    user_id: UUID | None = None,
    occurred_at: datetime | None = None,
) -> StockMovement:
    """
    Harakat yozadi va qoldiqni qatorni qulflab yangilaydi (parallel buyurtmalarda
    qoldiq yo'qolmasligi uchun). `qty` ishorali: chiqim manfiy.
    """
    await session.execute(
        insert(StockLevel)
        .values(tenant_id=tenant.id, warehouse_id=warehouse_id, product_id=product_id, qty=0)
        .on_conflict_do_nothing(index_elements=["warehouse_id", "product_id"])
    )
    level = await session.scalar(
        select(StockLevel)
        .where(StockLevel.warehouse_id == warehouse_id, StockLevel.product_id == product_id)
        .with_for_update()
    )
    assert level is not None

    new_qty = level.qty + qty
    if qty < 0 and new_qty < 0 and not tenant.allow_negative_stock:
        raise InsufficientStock(product_id, level.qty, -qty)
    level.qty = new_qty

    movement = StockMovement(
        tenant_id=tenant.id,
        warehouse_id=warehouse_id,
        product_id=product_id,
        kind=kind,
        qty=qty,
        order_id=order_id,
        unit_cost=unit_cost,
        expires_on=expires_on,
        note=note,
        created_by_id=user_id,
        **({"created_at": occurred_at} if occurred_at else {}),
    )
    session.add(movement)
    return movement


async def counted_delta(
    session: AsyncSession,
    *,
    warehouse_id: UUID,
    product_id: UUID,
    counted: Decimal,
    at: datetime | None = None,
) -> Decimal:
    """
    Inventarizatsiya farqi: sanalgan miqdor minus o'sha paytdagi qoldiq. `at` berilsa
    (offline sanalgan), undan keyingi harakatlar hisobdan chiqarib qaraladi — oradagi
    sotuv yo'qolmaydi.
    """
    current = await session.scalar(
        select(StockLevel.qty).where(
            StockLevel.warehouse_id == warehouse_id, StockLevel.product_id == product_id
        )
    ) or Decimal(0)
    if at is not None:
        current -= await session.scalar(
            select(func.coalesce(func.sum(StockMovement.qty), 0)).where(
                StockMovement.warehouse_id == warehouse_id,
                StockMovement.product_id == product_id,
                StockMovement.created_at > at,
            )
        )
    return counted - current
