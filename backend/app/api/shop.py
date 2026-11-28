"""Mini App (B2C mijoz) API — /api/shop/{slug}/..."""

import json
from datetime import timedelta
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy import select

from app.api.deps import AnyShopTenant, Session, ShopCustomer, ShopTenant
from app.api.orders import order_error, order_out
from app.core.config import get_settings
from app.core.security import InitDataError, create_token, validate_init_data
from app.models import Category, Customer, Order, OrderChannel
from app.schemas import (
    MiniAppAuthIn,
    OrderCreateIn,
    OrderOut,
    ShopCatalogOut,
    ShopInfoOut,
    ShopProductOut,
)
from app.services import inpay, notify, salesdoc, shop_payments, web_store
from app.services.orders import LineIn, OrderError, create_order
from app.services.shop_catalog import shop_products

router = APIRouter(prefix="/api/shop/{slug}", tags=["shop"])


@router.get("", response_model=ShopInfoOut)
async def shop_info(tenant: ShopTenant):
    return tenant


@router.post("/auth")
async def auth(body: MiniAppAuthIn, tenant: ShopTenant, session: Session):
    if not tenant.bot_token:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "bot_not_configured")
    try:
        tg = validate_init_data(body.init_data, tenant.bot_token, get_settings().tg_init_data_ttl)
    except InitDataError as e:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "bad_init_data") from e

    customer = await session.scalar(
        select(Customer).where(Customer.tenant_id == tenant.id, Customer.telegram_id == tg["id"])
    )
    if customer is None:
        lang = tg.get("language_code") or ""
        customer = Customer(
            tenant_id=tenant.id,
            telegram_id=tg["id"],
            locale="ru" if lang.startswith("ru") else tenant.default_locale,
        )
        session.add(customer)
    customer.telegram_username = tg.get("username")
    if not customer.full_name:
        customer.full_name = " ".join(filter(None, [tg.get("first_name"), tg.get("last_name")]))
    await session.commit()
    return {
        "access_token": create_token(customer.id, "customer", tenant.id),
        "customer": {
            "id": customer.id,
            "full_name": customer.full_name,
            "phone": customer.phone,
            "address": customer.address,
            "locale": customer.locale,
        },
    }


@router.post("/auth/guest")
async def guest_auth(tenant: ShopTenant, session: Session):
    """Brauzerdagi xaridor uchun yangi bo'sh mijoz va uzoq muddatli token."""
    if not tenant.web_store_enabled:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "web_store_disabled")
    customer = Customer(tenant_id=tenant.id, locale=tenant.default_locale)
    session.add(customer)
    await session.commit()
    ttl = timedelta(days=get_settings().refresh_token_days)
    return {"access_token": create_token(customer.id, "customer", tenant.id, ttl=ttl)}


@router.get("/catalog", response_model=ShopCatalogOut)
async def catalog(tenant: ShopTenant, session: Session):
    categories = await session.scalars(
        select(Category)
        .where(Category.tenant_id == tenant.id, Category.is_active.is_(True))
        .order_by(Category.sort, Category.id)
    )
    products = []
    for p, qty in await shop_products(session, tenant.id):
        out = ShopProductOut.model_validate(p)
        # Inventarizatsiya qilinmagan (qoldiq yozuvi yo'q) mahsulot mavjud deb hisoblanadi
        out.stock_status = "unknown" if qty is None else "in"
        out.in_stock = True
        out.stock_qty = float(qty) if qty is not None else None
        products.append(out)
    return ShopCatalogOut(categories=list(categories), products=products)


@router.post("/orders", response_model=OrderOut, status_code=201)
async def place_order(body: OrderCreateIn, ctx: ShopCustomer, session: Session, background: BackgroundTasks):
    if ctx.customer.telegram_id is None:
        try:
            body.contact_phone = await web_store.check_order(session, ctx.tenant, body.contact_phone)
        except web_store.GuestError as e:
            code = 429 if e.code == "too_many_orders" else 422
            raise HTTPException(code, e.code) from e
    try:
        order = await create_order(
            session,
            ctx.tenant,
            [LineIn(i.product_id, i.qty) for i in body.items],
            customer_id=ctx.customer.id,
            channel=OrderChannel.MINIAPP,
            **body.model_dump(exclude={"items"}),
        )
    except OrderError as e:
        raise order_error(e) from e
    # Keyingi buyurtma uchun kontaktlarni eslab qolamiz
    ctx.customer.phone = body.contact_phone
    ctx.customer.address = body.address
    ctx.customer.full_name = body.contact_name
    await session.commit()
    await session.refresh(order)
    background.add_task(notify.new_order_to_staff, order.id)
    background.add_task(notify.order_status_to_customer, order.id)
    background.add_task(salesdoc.push_order, order.id)
    return order_out(order)


@router.get("/orders", response_model=list[OrderOut])
async def my_orders(ctx: ShopCustomer, session: Session):
    orders = await session.scalars(
        select(Order)
        .where(Order.tenant_id == ctx.tenant.id, Order.customer_id == ctx.customer.id)
        .order_by(Order.id.desc())
        .limit(30)
    )
    return [order_out(o) for o in orders.unique()]


class CheckoutOut(BaseModel):
    paid: bool
    url: str | None


@router.post("/orders/{order_id}/pay", response_model=CheckoutOut)
async def pay_order(order_id: UUID, ctx: ShopCustomer, session: Session, background: BackgroundTasks):
    found = await session.scalar(
        select(Order.id).where(
            Order.id == order_id, Order.tenant_id == ctx.tenant.id, Order.customer_id == ctx.customer.id
        )
    )
    if found is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    try:
        url, result = await shop_payments.checkout(session, ctx.tenant, found)
    except shop_payments.PaymentError as e:
        raise HTTPException(status.HTTP_409_CONFLICT, e.code) from e
    except inpay.InpayError as e:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, e.code) from e
    if result:
        background.add_task(notify.online_payment, found, result)
    return CheckoutOut(paid=url is None and result != shop_payments.MISMATCH, url=url)


@router.post("/payments/webhook", include_in_schema=False)
async def payment_webhook(
    request: Request, tenant: AnyShopTenant, session: Session, background: BackgroundTasks
):
    raw = await request.body()
    try:
        provider_id = str(json.loads(raw)["data"]["object"]["id"])
    except (ValueError, KeyError, TypeError) as e:
        raise HTTPException(422, "bad_payload") from e
    found = (
        await session.execute(
            select(Order.id, Order.payment_account).where(
                Order.tenant_id == tenant.id, Order.payment_provider_id == provider_id
            )
        )
    ).first()
    if found:
        order_id, account = found
        secret = shop_payments.secret_for(tenant, account)
        signature = request.headers.get("X-Inpay-Signature", "")
        if secret and not inpay.valid_signature(signature, raw, secret):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "bad_signature")
        try:
            result = await shop_payments.sync(session, tenant, order_id)
        except inpay.InpayError as e:
            # 5xx — inPAY keyinroq qayta yuboradi
            raise HTTPException(status.HTTP_502_BAD_GATEWAY, e.code) from e
        if result:
            background.add_task(notify.online_payment, order_id, result)
    return {"ok": True}
