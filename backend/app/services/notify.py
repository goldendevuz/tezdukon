"""
Telegram bildirishnomalari. Har funksiya o'z sessiyasini ochadi — BackgroundTasks'dan
javob qaytgandan keyin chaqiriladi. Xato bo'lsa log qilinadi, buyurtma oqimi to'xtamaydi.
"""

import io
import logging
from html import escape
from uuid import UUID

from aiogram.exceptions import TelegramAPIError
from sqlalchemy import select

from app.bot.runtime import get_bot, tenant_bot
from app.bot.texts import money, t
from app.core.config import get_settings
from app.core.db import SessionLocal
from app.models import (
    Customer,
    Order,
    PaymentMethod,
    Role,
    SubscriptionPayment,
    Tenant,
    User,
)
from app.services import inpay, platform_grace, shop_payments
from app.services.hr import tz_of

log = logging.getLogger(__name__)

STAFF_NOTIFY_ROLES = (Role.OWNER, Role.ADMIN, Role.OPERATOR)


async def _load(order_id: UUID):
    session = SessionLocal()
    order = await session.get(Order, order_id)
    tenant = await session.get(Tenant, order.tenant_id) if order else None
    return session, order, tenant


async def _staff(session, tenant: Tenant) -> list[User]:
    users = await session.scalars(
        select(User).where(
            User.tenant_id == tenant.id, User.is_active.is_(True), User.telegram_id.is_not(None)
        )
    )
    return [u for u in users if any(r in u.roles for r in STAFF_NOTIFY_ROLES)]


def _order_summary(order: Order) -> str:
    lines = [f"• {i.name} × {i.qty.normalize():f} = {money(i.line_total)}" for i in order.items]
    pay = {PaymentMethod.CARD_TRANSFER: "💳 karta", PaymentMethod.ONLINE: "🌐 onlayn"}.get(
        order.payment_method, "💵 naqd"
    )
    location = (
        f"🧭 https://maps.google.com/?q={order.latitude},{order.longitude}\n"
        if order.latitude is not None and order.longitude is not None
        else ""
    )
    return (
        f"🆕 <b>Buyurtma #{order.number}</b> — {money(order.total)} so'm ({pay})\n"
        f"👤 {escape(order.contact_name)}, {escape(order.contact_phone)}\n📍 {escape(order.address)}\n"
        + location
        + (f"💬 {escape(order.comment)}\n" if order.comment else "")
        + "\n"
        + "\n".join(lines)
        + f"\n\n{get_settings().public_url.rstrip('/')}/panel/orders/{order.id}"
    )


async def subscription_paid(payment_id: UUID) -> None:
    """Obuna to'lovi haqida platforma botidan: to'lagan xodimga va administratorlarga."""
    s = get_settings()
    if not s.platform_bot_token:
        return
    async with SessionLocal() as session:
        payment = await session.get(SubscriptionPayment, payment_id)
        if payment is None:
            return
        tenant = await session.get(Tenant, payment.tenant_id)
        user = await session.get(User, payment.user_id) if payment.user_id else None
    until = payment.period_end.astimezone(tz_of(tenant)).strftime("%d.%m.%Y")
    text = (
        f"✅ <b>{escape(tenant.name)}</b> — obuna to'landi: {money(payment.amount)} so'm\n"
        f"Amal qiladi: {until} gacha"
    )
    chats = set(s.platform_admin_ids)
    if user and user.platform_telegram_id:
        chats.add(user.platform_telegram_id)
    bot = get_bot(s.platform_bot_token)
    for chat_id in chats:
        try:
            await bot.send_message(chat_id, text)
        except TelegramAPIError:
            log.exception("subscription notify failed chat=%s", chat_id)


async def online_payment(order_id: UUID, result: str) -> None:
    """Onlayn to'lov natijasi: xodimlarga (muammo bo'lsa ogohlantirish) va mijozga."""
    session, order, tenant = await _load(order_id)
    async with session:
        if not order or not (bot := tenant_bot(tenant)):
            return
        total = money(order.total)
        staff_text = {
            "paid": f"✅ Buyurtma #{order.number}: {total} so'm onlayn to'landi",
            "paid_cancelled": f"⚠️ Bekor qilingan buyurtma #{order.number} uchun {total} so'm "
            "to'landi — pulni qaytaring",
            "mismatch": f"⚠️ Buyurtma #{order.number}: to'langan summa buyurtmaga mos emas — "
            "inPAY kabinetini tekshiring",
        }[result]
        chats = [u.telegram_id for u in await _staff(session, tenant)]
        for chat_id in chats:
            try:
                await bot.send_message(chat_id, staff_text)
            except TelegramAPIError:
                log.exception("payment notify failed order=%s", order.id)
        customer = await session.get(Customer, order.customer_id) if order.customer_id else None
        if order.payment_account == "platform":
            # Birinchi to'lovdan keyin muddat haqida darhol ogohlantiriladi
            await platform_grace.warn_due()
        if result == "paid" and customer and customer.telegram_id:
            try:
                await bot.send_message(
                    customer.telegram_id,
                    t("paid_online", customer.locale, number=order.number, total=total),
                )
            except TelegramAPIError:
                log.exception("customer notify failed order=%s", order.id)


async def close_payment_link(order_id: UUID) -> None:
    session, order, tenant = await _load(order_id)
    async with session:
        if not order:
            return
        try:
            result = await shop_payments.close_link(session, tenant, order_id)
        except inpay.InpayError:
            log.exception("payment link close failed order=%s", order_id)
            return
    if result:
        await online_payment(order_id, result)


async def new_order_to_staff(order_id: UUID) -> None:
    session, order, tenant = await _load(order_id)
    async with session:
        if not order or not (bot := tenant_bot(tenant)):
            return
        text = _order_summary(order)
        for user in await _staff(session, tenant):
            try:
                await bot.send_message(user.telegram_id, text)
            except TelegramAPIError:
                log.exception("staff notify failed user=%s", user.id)


async def delivery_fee_to_customer(order_id: UUID) -> None:
    session, order, tenant = await _load(order_id)
    async with session:
        if not order or not order.customer_id or not (bot := tenant_bot(tenant)):
            return
        customer = await session.get(Customer, order.customer_id)
        if not customer or not customer.telegram_id:
            return
        text = t(
            "delivery_fee",
            customer.locale,
            number=order.number,
            fee=money(order.delivery_fee),
            total=money(order.total),
        )
        try:
            await bot.send_message(customer.telegram_id, text)
        except TelegramAPIError:
            log.exception("customer notify failed order=%s", order.id)


async def order_status_to_customer(order_id: UUID) -> None:
    session, order, tenant = await _load(order_id)
    async with session:
        if not order or not order.customer_id or not (bot := tenant_bot(tenant)):
            return
        customer = await session.get(Customer, order.customer_id)
        if not customer or not customer.telegram_id:
            return
        loc = customer.locale
        text = t(f"status_{order.status}", loc, number=order.number, total=money(order.total))
        if (
            order.status == "new"
            and order.payment_method == PaymentMethod.CARD_TRANSFER
            and tenant.payment_card_number
        ):
            text += t(
                "pay_by_card",
                loc,
                card=tenant.payment_card_number,
                holder=tenant.payment_card_holder or "",
                total=money(order.total),
            )
        if order.status == "new" and order.payment_method == PaymentMethod.ONLINE:
            text += t("pay_online", loc)
        try:
            await bot.send_message(customer.telegram_id, text)
        except TelegramAPIError:
            log.exception("customer notify failed order=%s", order.id)


async def order_to_courier(order_id: UUID) -> None:
    session, order, tenant = await _load(order_id)
    async with session:
        if not order or not order.courier_id or not (bot := tenant_bot(tenant)):
            return
        courier = await session.get(User, order.courier_id)
        if not courier or not courier.telegram_id:
            return
        try:
            await bot.send_message(courier.telegram_id, "🚚 Sizga biriktirildi:\n\n" + _order_summary(order))
        except TelegramAPIError:
            log.exception("courier notify failed order=%s", order.id)


async def receipt_to_staff(order_id: UUID) -> None:
    session, order, tenant = await _load(order_id)
    async with session:
        if not order or not order.payment_receipt_file_id or not (bot := tenant_bot(tenant)):
            return
        caption = (
            f"💳 <b>Chek: buyurtma #{order.number}</b> — {money(order.total)} so'm\n"
            f"👤 {escape(order.contact_name)}, {escape(order.contact_phone)}"
        )
        for user in await _staff(session, tenant):
            try:
                await bot.send_photo(user.telegram_id, order.payment_receipt_file_id, caption=caption)
            except TelegramAPIError:
                log.exception("receipt notify failed user=%s", user.id)


async def download_file(tenant: Tenant, file_id: str) -> bytes:
    bot = tenant_bot(tenant)
    if bot is None:
        return b""
    buf = io.BytesIO()
    await bot.download(file_id, destination=buf)
    return buf.getvalue()
