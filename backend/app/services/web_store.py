"""
Veb-vitrina mehmonlari: Telegramsiz, brauzerdan buyurtma beradigan xaridorlar.

Har mehmon alohida mijoz bo'ladi — telefon raqami bo'yicha mavjud mijozga ULANMAYDI, aks holda
birov raqamini yozgan odam uning buyurtmalar tarixini ko'rib qolardi.
"""

from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import normalize_phone
from app.models import Customer, Order, Tenant

#: Soxta buyurtmalardan himoya: bir soatda bitta raqamdan va butun do'konga mehmonlardan
PER_PHONE_HOURLY = 5
PER_SHOP_HOURLY = 30


class GuestError(Exception):
    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


async def check_order(session: AsyncSession, tenant: Tenant, phone: str) -> str:
    """Mehmon buyurtmasini tekshiradi va bir xil ko'rinishdagi telefon raqamini qaytaradi."""
    if not tenant.web_store_enabled:
        raise GuestError("web_store_disabled")
    digits = sum(c.isdigit() for c in phone)
    if not 9 <= digits <= 15:
        raise GuestError("phone_required")
    phone = normalize_phone(phone)
    # Qator qulfi: bir vaqtda kelgan so'rovlar chegaradan o'tib ketmaydi
    await session.execute(select(Tenant.id).where(Tenant.id == tenant.id).with_for_update())
    recent = (
        select(func.count(Order.id))
        .join(Customer, Customer.id == Order.customer_id)
        .where(
            Order.tenant_id == tenant.id,
            Customer.telegram_id.is_(None),
            Order.created_at > datetime.now(UTC) - timedelta(hours=1),
        )
    )
    if (
        await session.scalar(recent.where(Order.contact_phone == phone)) >= PER_PHONE_HOURLY
        or await session.scalar(recent) >= PER_SHOP_HOURLY
    ):
        raise GuestError("too_many_orders")
    return phone
