"""Mijozga ko'rinadigan mahsulotlar — Mini App va AI sotuvchi bir xil qoidadan foydalanadi."""

from decimal import Decimal
from uuid import UUID

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Product, StockLevel


async def shop_products(
    session: AsyncSession, tenant_id: UUID, *where
) -> list[tuple[Product, Decimal | None]]:
    """
    (mahsulot, qoldiq) juftliklari: faol, do'konda ko'rsatiladigan, narxi va rasmi bor.
    Qoldiq yozuvi bor-u 0/manfiy bo'lsa — tugagan, ko'rsatilmaydi. Yozuv yo'q (inventarizatsiya
    qilinmagan) bo'lsa qoldiq `None` va mahsulot mavjud deb hisoblanadi.
    """
    stock = (
        select(StockLevel.product_id, func.sum(StockLevel.qty).label("qty"))
        .where(StockLevel.tenant_id == tenant_id)
        .group_by(StockLevel.product_id)
        .subquery()
    )
    rows = await session.execute(
        select(Product, stock.c.qty)
        .outerjoin(stock, stock.c.product_id == Product.id)
        .where(
            Product.tenant_id == tenant_id,
            Product.is_active.is_(True),
            Product.show_in_shop.is_(True),
            Product.price > 0,
            Product.image_url.is_not(None),
            or_(stock.c.qty.is_(None), stock.c.qty > 0),
            *where,
        )
        .order_by(Product.sort, Product.name_ru)
    )
    return [(p, qty) for p, qty in rows]
