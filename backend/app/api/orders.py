from datetime import UTC, datetime, time
from decimal import Decimal
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, HTTPException, Query, status
from fastapi.responses import Response
from sqlalchemy import func, select

from app.api.deps import Offline, Session, Staff, StaffCtx, begin_operation, require_roles
from app.models import (
    Order,
    OrderChannel,
    OrderStatus,
    PaymentMethod,
    PaymentStatus,
    Product,
    Role,
    User,
)
from app.schemas import (
    DashboardOut,
    OrderOut,
    OrderPatch,
    OrderStatusIn,
    Page,
    PanelOrderIn,
)
from app.services import notify
from app.services.orders import LineIn, OrderError, change_status, create_order

router = APIRouter(prefix="/api", tags=["orders"])
operator = require_roles(Role.ADMIN, Role.OPERATOR, Role.COURIER, Role.CASHIER)


def order_out(order: Order) -> OrderOut:
    out = OrderOut.model_validate(order)
    out.has_receipt = bool(order.payment_receipt_file_id)
    return out


def order_error(e: OrderError) -> HTTPException:
    code = status.HTTP_409_CONFLICT if e.code == "insufficient_stock" else 422
    return HTTPException(code, {"code": e.code, "detail": str(e)})


def courier_only(user: User) -> bool:
    """Faqat kuryer (boshqa boshqaruv roli yo'q) — o'ziga biriktirilgan buyurtmalar bilan cheklanadi."""
    return Role.COURIER in user.roles and not user.has_any(Role.ADMIN, Role.OPERATOR, Role.CASHIER)


#: Kuryer o'zi o'zgartira oladigan holatlar (tasdiqlash/bekor qilish — operatorniki)
COURIER_STATUSES = {OrderStatus.DELIVERING, OrderStatus.DELIVERED}


async def _get_order(session: Session, ctx: StaffCtx, order_id: UUID, *, lock=False) -> Order:
    query = select(Order).where(Order.id == order_id, Order.tenant_id == ctx.tenant.id)
    if courier_only(ctx.user):
        query = query.where(Order.courier_id == ctx.user.id)
    if lock:
        query = query.with_for_update(of=Order)
    order = await session.scalar(query)
    if order is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    return order


@router.get("/orders", response_model=Page[OrderOut])
async def list_orders(
    ctx: Staff,
    session: Session,
    status_: list[OrderStatus] | None = Query(None, alias="status"),
    q: str | None = None,
    mine: bool = False,
    limit: int = Query(50, le=200),
    offset: int = 0,
):
    query = select(Order).where(Order.tenant_id == ctx.tenant.id)
    if status_:
        query = query.where(Order.status.in_(status_))
    if q:
        if q.isdigit():
            query = query.where((Order.number == int(q)) | Order.contact_phone.contains(q))
        else:
            query = query.where(Order.contact_name.ilike(f"%{q}%"))
    # "Yetkazishlarim" (mine=true) yoki faqat kuryer roli — o'ziga biriktirilganlar
    if mine or courier_only(ctx.user):
        query = query.where(Order.courier_id == ctx.user.id)

    total = await session.scalar(select(func.count()).select_from(query.subquery()))
    orders = await session.scalars(query.order_by(Order.id.desc()).limit(limit).offset(offset))
    return Page(items=[order_out(o) for o in orders.unique()], total=total or 0)


@router.get("/orders/{order_id}", response_model=OrderOut)
async def get_order(order_id: UUID, ctx: Staff, session: Session):
    return order_out(await _get_order(session, ctx, order_id))


@router.post("/orders", response_model=OrderOut, status_code=201)
async def create_panel_order(body: PanelOrderIn, session: Session, meta: Offline, ctx: StaffCtx = operator):
    """Operator telefon orqali qabul qilgan buyurtmani kiritadi."""
    op = await begin_operation(session, ctx, meta, "order.create")
    if op.replay is not None:
        # Kalit shu xodimniki: o'zi kiritgan buyurtma (kuryerga biriktirilmagan bo'lsa ham)
        done = await session.scalar(
            select(Order).where(Order.id == UUID(op.replay["order_id"]), Order.tenant_id == ctx.tenant.id)
        )
        if done is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND)
        return order_out(done)
    try:
        order = await create_order(
            session,
            ctx.tenant,
            [LineIn(i.product_id, i.qty) for i in body.items],
            customer_id=None,
            channel=OrderChannel.PANEL,
            **body.model_dump(exclude={"items", "expected_total"}),
        )
    except OrderError as e:
        raise order_error(e) from e
    # Offline kiritilgan buyurtma: mijozga aytilgan summa o'zgargan bo'lsa, operator ko'radi
    if body.expected_total is not None and body.expected_total != order.total:
        raise HTTPException(status.HTTP_409_CONFLICT, {"code": "price_changed", "detail": str(order.total)})
    if op.occurred_at:
        order.created_at = op.occurred_at
    op.finish(order_id=str(order.id))
    await session.commit()
    await session.refresh(order)
    return order_out(order)


@router.post("/orders/{order_id}/status", response_model=OrderOut)
async def set_status(
    order_id: UUID,
    body: OrderStatusIn,
    background: BackgroundTasks,
    session: Session,
    meta: Offline,
    ctx: StaffCtx = operator,
):
    op = await begin_operation(session, ctx, meta, f"order.status:{order_id}:{body.status}")
    if op.replay is not None:
        return order_out(await _get_order(session, ctx, order_id))
    order = await _get_order(session, ctx, order_id, lock=True)
    if courier_only(ctx.user) and body.status not in COURIER_STATUSES:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "courier_cannot_set_status")
    # Navbatdagi amal kechikib kelganda holat allaqachon shunday bo'lishi mumkin
    changed = not (meta.key and order.status == body.status)
    if changed:
        try:
            await change_status(
                session,
                ctx.tenant,
                order,
                body.status,
                user_id=ctx.user.id,
                occurred_at=op.occurred_at,
            )
        except OrderError as e:
            raise order_error(e) from e
    op.finish()
    await session.commit()
    await session.refresh(order)
    if changed and not (op.stale and body.status == OrderStatus.DELIVERING):
        background.add_task(notify.order_status_to_customer, order.id)
    if changed and body.status == OrderStatus.CANCELLED and order.payment_provider_id:
        background.add_task(notify.close_payment_link, order.id)
    return order_out(order)


@router.patch("/orders/{order_id}", response_model=OrderOut)
async def patch_order(
    order_id: UUID,
    body: OrderPatch,
    background: BackgroundTasks,
    session: Session,
    meta: Offline,
    ctx: StaffCtx = operator,
):
    op = await begin_operation(session, ctx, meta, f"order.patch:{order_id}")
    if op.replay is not None:
        return order_out(await _get_order(session, ctx, order_id))
    order = await _get_order(session, ctx, order_id, lock=True)
    data = body.model_dump(exclude_unset=True)
    # Kuryer faqat naqd pul olinganini belgilaydi
    if courier_only(ctx.user) and (set(data) - {"payment_status"} or data.get("payment_status") != "paid"):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "courier_can_only_mark_paid")
    if "courier_id" in data and data["courier_id"] is not None:
        courier = await session.get(User, data["courier_id"])
        if courier is None or courier.tenant_id != ctx.tenant.id:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "bad_courier")
    # Onlayn to'lovni inPAY tasdiqlaydi; qo'lda faqat ega/administrator (masalan, naqd to'lansa)
    if (
        "payment_status" in data
        and order.payment_method == PaymentMethod.ONLINE
        and not ctx.user.has_any(Role.ADMIN)
    ):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "online_payment_automatic")
    fee = data.pop("delivery_fee", None)
    fee_changed = fee is not None and fee != order.delivery_fee
    if fee_changed:
        # Yopilgan yoki to'langan buyurtma summasi o'zgarmaydi
        if order.status in (OrderStatus.DELIVERED, OrderStatus.CANCELLED) or order.payment_status == "paid":
            raise HTTPException(status.HTTP_409_CONFLICT, "order_total_locked")
        order.delivery_fee = fee
        order.total = order.subtotal + fee
    for k, v in data.items():
        setattr(order, k, v)
    op.finish()
    await session.commit()
    await session.refresh(order)
    if data.get("courier_id"):
        background.add_task(notify.order_to_courier, order.id)
    if fee_changed:
        background.add_task(notify.delivery_fee_to_customer, order.id)
        if order.payment_provider_id:
            background.add_task(notify.close_payment_link, order.id)
    return order_out(order)


@router.get("/orders/{order_id}/receipt")
async def order_receipt(order_id: UUID, ctx: Staff, session: Session):
    """Mijoz botga yuborgan to'lov cheki suratini Telegram'dan olib beradi."""
    order = await _get_order(session, ctx, order_id)
    if not order.payment_receipt_file_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    content = await notify.download_file(ctx.tenant, order.payment_receipt_file_id)
    return Response(content, media_type="image/jpeg")


@router.get("/dashboard", response_model=DashboardOut)
async def dashboard(ctx: Staff, session: Session):
    tid = ctx.tenant.id
    start = datetime.combine(datetime.now(UTC).date(), time.min, UTC)
    not_cancelled = Order.status != OrderStatus.CANCELLED

    async def count(*where) -> int:
        return await session.scalar(select(func.count(Order.id)).where(Order.tenant_id == tid, *where)) or 0

    # Tushum — faqat to'langan buyurtmalar; to'lanmaganlari "kutilayotgan" alohida ko'rsatiladi
    revenue = await session.scalar(
        select(func.coalesce(func.sum(Order.total), 0)).where(
            Order.tenant_id == tid,
            Order.created_at >= start,
            not_cancelled,
            Order.payment_status == PaymentStatus.PAID,
        )
    )
    expected = await session.scalar(
        select(func.coalesce(func.sum(Order.total), 0)).where(
            Order.tenant_id == tid,
            Order.created_at >= start,
            not_cancelled,
            Order.payment_status != PaymentStatus.PAID,
        )
    )
    no_price = await session.scalar(
        select(func.count(Product.id)).where(
            Product.tenant_id == tid, Product.is_active.is_(True), Product.price == 0
        )
    )
    return DashboardOut(
        orders_today=await count(Order.created_at >= start, not_cancelled),
        revenue_today=int(revenue or Decimal(0)),
        expected_today=int(expected or Decimal(0)),
        new_orders=await count(Order.status == OrderStatus.NEW),
        delivering=await count(Order.status == OrderStatus.DELIVERING),
        pending_payment_checks=await count(
            Order.payment_status == PaymentStatus.PENDING_CHECK, not_cancelled
        ),
        products_without_price=no_price or 0,
    )
