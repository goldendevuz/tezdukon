"""Mini App (B2C mijoz) API — /api/shop/{slug}/..."""

from fastapi import APIRouter, BackgroundTasks, HTTPException, status
from sqlalchemy import func, select

from app.api.deps import Session, ShopCustomer, ShopTenant
from app.api.orders import order_error, order_out
from app.core.config import get_settings
from app.core.security import InitDataError, create_token, validate_init_data
from app.models import Category, Customer, Order, OrderChannel, Product, StockLevel
from app.schemas import (
    MiniAppAuthIn,
    OrderCreateIn,
    OrderOut,
    ShopCatalogOut,
    ShopInfoOut,
    ShopProductOut,
)
from app.services import notify, salesdoc
from app.services.orders import LineIn, OrderError, create_order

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


@router.get("/catalog", response_model=ShopCatalogOut)
async def catalog(tenant: ShopTenant, session: Session):
    categories = await session.scalars(
        select(Category)
        .where(Category.tenant_id == tenant.id, Category.is_active.is_(True))
        .order_by(Category.sort, Category.id)
    )
    stock = (
        select(StockLevel.product_id, func.sum(StockLevel.qty).label("qty"))
        .where(StockLevel.tenant_id == tenant.id)
        .group_by(StockLevel.product_id)
        .subquery()
    )
    rows = await session.execute(
        select(Product, stock.c.qty)
        .outerjoin(stock, stock.c.product_id == Product.id)
        .where(
            Product.tenant_id == tenant.id,
            Product.is_active.is_(True),
            Product.show_in_shop.is_(True),
            Product.price > 0,
            Product.image_url.is_not(None),
        )
        .order_by(Product.sort, Product.name_ru)
    )
    products = []
    for p, qty in rows:
        # Qoldiq yozuvi bor-u, lekin 0/manfiy — tugagan, mijozga ko'rsatilmaydi
        if qty is not None and qty <= 0:
            continue
        out = ShopProductOut.model_validate(p)
        # Inventarizatsiya qilinmagan (qoldiq yozuvi yo'q) mahsulot mavjud deb hisoblanadi
        out.stock_status = "unknown" if qty is None else "in"
        out.in_stock = True
        out.stock_qty = float(qty) if qty is not None else None
        products.append(out)
    return ShopCatalogOut(categories=list(categories), products=products)


@router.post("/orders", response_model=OrderOut, status_code=201)
async def place_order(body: OrderCreateIn, ctx: ShopCustomer, session: Session, background: BackgroundTasks):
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
