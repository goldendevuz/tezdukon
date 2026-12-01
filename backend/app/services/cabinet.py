"""Platforma botidagi kabinet: hisobni telefon orqali ulash va do'kon ko'rsatkichlari."""

from dataclasses import dataclass
from datetime import datetime, time

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Order, OrderStatus, PaymentStatus, Role, Tenant, User
from app.services.hr import tz_of


@dataclass
class ShopCard:
    name: str
    bot_username: str | None
    orders_today: int
    new_orders: int
    #: Faqat ega va administratorga ko'rsatiladi
    revenue_today: int | None


async def accounts(session: AsyncSession, telegram_id: int) -> list[tuple[User, Tenant]]:
    rows = await session.execute(
        select(User, Tenant)
        .join(Tenant, Tenant.id == User.tenant_id)
        .where(
            User.platform_telegram_id == telegram_id,
            User.is_active.is_(True),
            Tenant.is_active.is_(True),
        )
        .order_by(User.id)
    )
    return [(user, tenant) for user, tenant in rows]


async def link_by_phone(session: AsyncSession, telegram_id: int, phone: str) -> int:
    """Telefon Telegram tomonidan tasdiqlangan bo'lishi shart (kontakt egasi = yuboruvchi)."""
    await unlink(session, telegram_id)
    result = await session.execute(
        update(User)
        .where(User.phone == phone, User.is_active.is_(True))
        .values(platform_telegram_id=telegram_id)
    )
    await session.commit()
    return result.rowcount


async def unlink(session: AsyncSession, telegram_id: int) -> None:
    await session.execute(
        update(User).where(User.platform_telegram_id == telegram_id).values(platform_telegram_id=None)
    )
    await session.commit()


async def shop_card(session: AsyncSession, user: User, tenant: Tenant) -> ShopCard:
    zone = tz_of(tenant)
    start = datetime.combine(datetime.now(zone).date(), time.min, zone)
    mine = Order.tenant_id == tenant.id
    today = (
        mine,
        Order.created_at >= start,
        Order.status != OrderStatus.CANCELLED,
        Order.payment_status == PaymentStatus.PAID,
    )
    count, revenue = (
        await session.execute(
            select(func.count(Order.id), func.coalesce(func.sum(Order.total), 0)).where(*today)
        )
    ).one()
    new = await session.scalar(select(func.count(Order.id)).where(mine, Order.status == OrderStatus.NEW))
    return ShopCard(
        name=tenant.name,
        bot_username=tenant.bot_username,
        orders_today=count,
        new_orders=new or 0,
        revenue_today=int(revenue) if user.has_any(Role.ADMIN) else None,
    )
