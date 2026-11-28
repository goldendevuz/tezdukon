"""
Xaridorning onlayn to'lovi — do'konning O'Z inPAY kassasi orqali: pul to'g'ridan-to'g'ri do'konga
tushadi, Tezdukon uni ushlab turmaydi.

Buyurtma faqat inPAY'dan so'ralgan holat va summa mos kelganda «to'langan» bo'ladi.
"""

import logging
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.ids import uuid7
from app.models import Order, OrderStatus, PaymentMethod, PaymentStatus, Tenant
from app.services import inpay

log = logging.getLogger(__name__)

MIN_AMOUNT = 1_000

#: sync natijasi: to'landi | to'landi, lekin buyurtma bekor qilingan | summa mos emas | o'zgarish yo'q
PAID, PAID_CANCELLED, MISMATCH = "paid", "paid_cancelled", "mismatch"


class PaymentError(Exception):
    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


async def connect(tenant: Tenant, key: str) -> None:
    """Kalitni inPAY'da tekshiradi va webhook imzo sirini oladi (sir faqat jonli kalitda beriladi)."""
    live = key.startswith("sk_live_")
    if not live and not (key.startswith("sk_test_") and get_settings().env == "dev"):
        raise PaymentError("live_key_required")
    try:
        if live:
            secret = (await inpay.request("GET", "/webhooks/secret/", key=key))["secret"]
        else:
            await inpay.request("GET", "/balance/", key=key)
            secret = None
    except inpay.InpayError as e:
        raise PaymentError("invalid_key" if e.code == "provider_error" else e.code) from e
    tenant.inpay_api_key = key
    tenant.inpay_webhook_secret = secret


async def _locked(session: AsyncSession, order_id: UUID) -> Order:
    query = select(Order).where(Order.id == order_id).with_for_update(of=Order)
    return await session.scalar(query.execution_options(populate_existing=True))


def _apply(order: Order, data: dict) -> str | None:
    if data.get("status") != "succeeded" or not inpay.accepted_mode(data):
        return None
    if data.get("amount") != order.total:
        log.error("inPAY summasi buyurtmaga mos emas: order=%s", order.id)
        return MISMATCH
    order.payment_status = PaymentStatus.PAID
    return PAID_CANCELLED if order.status == OrderStatus.CANCELLED else PAID


async def sync(session: AsyncSession, tenant: Tenant, order_id: UUID) -> str | None:
    order = await _locked(session, order_id)
    if (
        not tenant.inpay_api_key
        or not order.payment_provider_id
        or order.payment_status == PaymentStatus.PAID
    ):
        await session.rollback()
        return None
    data = await inpay.request("GET", f"/payments/{order.payment_provider_id}", key=tenant.inpay_api_key)
    result = _apply(order, data)
    await session.commit()
    return result


async def checkout(session: AsyncSession, tenant: Tenant, order_id: UUID) -> tuple[str | None, str | None]:
    """(to'lov sahifasi, sync natijasi). Buyurtma allaqachon to'langan bo'lsa sahifa bo'lmaydi."""
    order = await _locked(session, order_id)
    if order.payment_method != PaymentMethod.ONLINE or not tenant.inpay_api_key:
        raise PaymentError("online_unavailable")
    if order.payment_status == PaymentStatus.PAID:
        return None, None
    if order.status == OrderStatus.CANCELLED:
        raise PaymentError("order_cancelled")
    if order.total < MIN_AMOUNT:
        raise PaymentError("amount_too_small")
    key = tenant.inpay_api_key

    if order.payment_provider_id:
        data = await inpay.request("GET", f"/payments/{order.payment_provider_id}", key=key)
        if result := _apply(order, data):
            await session.commit()
            return None, result
        if data.get("status") not in ("canceled", "failed"):
            if order.payment_amount == order.total:
                return order.payment_url, None
            # Summa o'zgargan: eski havola yopilmaguncha yangisi ochilmaydi
            await inpay.request("POST", f"/payments/{order.payment_provider_id}/cancel", key=key)

    public = get_settings().public_url.rstrip("/")
    body = {
        "amount": order.total,
        "currency": "UZS",
        "description": f"{tenant.name}: buyurtma #{order.number}",
        "metadata": {"order_id": str(order.id), "tenant_id": str(tenant.id)},
    }
    # inPAY faqat ochiq internetdagi manzillarni qabul qiladi
    if public.startswith("https://"):
        body["return_url"] = f"{public}/app/?t={tenant.slug}"
        body["webhook_url"] = f"{public}/api/shop/{tenant.slug}/payments/webhook"
    data = await inpay.request(
        "POST", "/payments/", key=key, json=body, headers={"Idempotency-Key": str(uuid7())}
    )
    order.payment_provider_id = data["id"]
    order.payment_url = data["checkout_url"]
    order.payment_amount = order.total
    await session.commit()
    return data["checkout_url"], None


async def close_link(session: AsyncSession, tenant: Tenant, order_id: UUID) -> str | None:
    """Buyurtma bekor qilingan yoki summasi o'zgarganda ochiq havolani yopadi."""
    order = await session.get(Order, order_id, populate_existing=True)
    if not (order and order.payment_provider_id and tenant.inpay_api_key):
        return None
    if order.payment_status == PaymentStatus.PAID:
        return None
    try:
        await inpay.request("POST", f"/payments/{order.payment_provider_id}/cancel", key=tenant.inpay_api_key)
    except inpay.InpayError:
        # Yopib bo'lmadi — ehtimol xaridor to'lab ulgurgan
        return await sync(session, tenant, order_id)
    return None
