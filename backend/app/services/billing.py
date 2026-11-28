"""
Obuna to'lovi (inPAY API v2: https://inpay.uz/api/v2/).

Obuna muddati faqat inPAY'ning o'zidan so'ralgan holat bo'yicha uzayadi: webhook yoki brauzerdan
kelgan ma'lumotga ishonilmaydi. Muddat tugashi hozircha do'konni o'chirmaydi — faqat ogohlantiradi.
"""

import logging
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.models import SubscriptionPayment, Tenant, User
from app.services import inpay

log = logging.getLogger(__name__)

PERIOD_DAYS = 30
MONTH_OPTIONS = (1, 3, 12)
#: Yillik to'lovda 2 oy bepul
FREE_MONTHS = {12: 2}
#: Bepul tarifda (sinov va obuna tugagach) faol xodimlar soni, egasi bilan
FREE_STAFF_LIMIT = 3
#: Shu vaqt ichida qayta bosilsa, yangi to'lov ochilmaydi
REUSE_FOR = timedelta(minutes=30)


class BillingError(Exception):
    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


@dataclass
class Access:
    until: datetime
    active: bool
    trial: bool


def enabled() -> bool:
    return bool(get_settings().inpay_api_key)


def price_for(months: int) -> int:
    return get_settings().subscription_price * (months - FREE_MONTHS.get(months, 0))


def access(tenant: Tenant, now: datetime | None = None) -> Access:
    now = now or datetime.now(UTC)
    trial_end = tenant.created_at + timedelta(days=get_settings().subscription_trial_days)
    until = max(trial_end, tenant.paid_until or trial_end)
    return Access(until=until, active=until > now, trial=tenant.paid_until is None)


async def ensure_staff_slot(session: AsyncSession, tenant: Tenant) -> None:
    """Yana bir xodim yoqish mumkinmi. Mavjud xodimlarga tegilmaydi."""
    if access(tenant).active:
        return
    # Bir vaqtda kelgan ikki so'rov cheklovdan o'tib ketmasligi uchun tenant qatori qulflanadi
    await session.execute(select(Tenant.id).where(Tenant.id == tenant.id).with_for_update())
    count = await session.scalar(
        select(func.count()).select_from(User).where(User.tenant_id == tenant.id, User.is_active)
    )
    if count >= FREE_STAFF_LIMIT:
        raise BillingError("staff_limit")


async def _request(method: str, path: str, **kw) -> dict:
    try:
        return await inpay.request(method, path, key=get_settings().inpay_api_key, **kw)
    except inpay.InpayError as e:
        raise BillingError(e.code) from e


async def create_payment(
    session: AsyncSession, tenant: Tenant, user: User, months: int
) -> SubscriptionPayment:
    if not enabled():
        raise BillingError("billing_disabled")
    if months not in MONTH_OPTIONS:
        raise BillingError("bad_months")
    s = get_settings()
    amount = price_for(months)
    recent = await session.scalar(
        select(SubscriptionPayment)
        .where(
            SubscriptionPayment.tenant_id == tenant.id,
            SubscriptionPayment.status == "pending",
            SubscriptionPayment.months == months,
            SubscriptionPayment.amount == amount,
            SubscriptionPayment.checkout_url.is_not(None),
            SubscriptionPayment.created_at > datetime.now(UTC) - REUSE_FOR,
        )
        .order_by(SubscriptionPayment.id.desc())
        .limit(1)
    )
    if recent:
        return recent

    payment = SubscriptionPayment(tenant_id=tenant.id, user_id=user.id, months=months, amount=amount)
    session.add(payment)
    await session.flush()
    public = s.public_url.rstrip("/")
    body = {
        "amount": amount,
        "currency": "UZS",
        "description": f"Tezdukon «Biznes» obunasi: {tenant.name}, {months} oy",
        "metadata": {"payment_id": str(payment.id), "tenant_id": str(tenant.id)},
    }
    # inPAY faqat ochiq internetdagi manzillarni qabul qiladi
    if public.startswith("https://"):
        body["return_url"] = f"{public}/panel/billing"
        body["webhook_url"] = f"{public}/api/billing/webhook"
    data = await _request("POST", "/payments/", json=body, headers={"Idempotency-Key": str(payment.id)})
    payment.provider_id = data["id"]
    payment.checkout_url = data["checkout_url"]
    payment.livemode = bool(data.get("livemode"))
    await session.commit()
    await session.refresh(payment)
    return payment


async def sync_payment(session: AsyncSession, payment_id: UUID) -> bool:
    """Holatni inPAY'dan so'raydi. Obuna shu chaqiruvda uzaygan bo'lsa True qaytaradi."""
    provider_id = await session.scalar(
        select(SubscriptionPayment.provider_id).where(SubscriptionPayment.id == payment_id)
    )
    if not provider_id:
        return False
    data = await _request("GET", f"/payments/{provider_id}")

    # Qulflar: webhook va «tekshirish» bir vaqtda kelsa ham muddat bir marta uzayadi
    payment = await session.get(SubscriptionPayment, payment_id, with_for_update=True, populate_existing=True)
    if payment.status == "paid":
        await session.rollback()
        return False
    status = data.get("status")
    if status != "succeeded":
        if status in ("failed", "canceled"):
            payment.status = status
            await session.commit()
        else:
            await session.rollback()
        return False
    livemode = bool(data.get("livemode"))
    # Sinov to'lovi production'da obuna bermaydi
    if data.get("amount") != payment.amount or not inpay.accepted_mode(data):
        log.error("inPAY to'lovi qabul qilinmadi: %s (summa yoki rejim mos emas)", payment.id)
        await session.rollback()
        return False

    tenant = await session.get(Tenant, payment.tenant_id, with_for_update=True, populate_existing=True)
    now = datetime.now(UTC)
    start = max(now, access(tenant, now).until)
    tenant.paid_until = start + timedelta(days=PERIOD_DAYS * payment.months)
    payment.status = "paid"
    payment.livemode = livemode
    payment.paid_at = now
    payment.period_end = tenant.paid_until
    await session.commit()
    return True
