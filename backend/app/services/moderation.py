"""Moderatsiya xabarlari (platforma boti). BackgroundTasks'dan chaqiriladi."""

import logging
from html import escape
from uuid import UUID

from aiogram.exceptions import TelegramAPIError
from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup
from sqlalchemy import select

from app.bot.runtime import get_bot
from app.core.config import get_settings
from app.core.db import SessionLocal
from app.models import Moderation, Tenant, User

log = logging.getLogger(__name__)


def keyboard(tenant_id: UUID) -> InlineKeyboardMarkup:
    def button(text: str, action: str) -> InlineKeyboardButton:
        return InlineKeyboardButton(text=text, callback_data=f"mod:{action}:{tenant_id}")

    return InlineKeyboardMarkup(
        inline_keyboard=[
            [button("✅ Tasdiqlash", "approve")],
            [button("❌ Ma'lumot yetarli emas", "info"), button("❌ Taqiqlangan tovar", "goods")],
            [button("❌ Takroriy", "duplicate"), button("✍️ Boshqa sabab", "other")],
            [button("⛔ Bloklash", "block")],
        ]
    )


async def _send(chat_ids, text: str, markup=None) -> None:
    token = get_settings().platform_bot_token
    if not token:
        return
    bot = get_bot(token)
    for chat_id in chat_ids:
        try:
            await bot.send_message(chat_id, text, reply_markup=markup)
        except TelegramAPIError:
            log.exception("moderation notify failed chat=%s", chat_id)


async def submitted(tenant_id: UUID) -> None:
    async with SessionLocal() as session:
        tenant = await session.get(Tenant, tenant_id)
        owner = await session.scalar(
            select(User).where(User.tenant_id == tenant_id).order_by(User.id).limit(1)
        )
    if tenant is None or owner is None:
        return
    text = (
        "🆕 <b>Do'kon moderatsiyada</b>\n"
        f"🏪 {escape(tenant.name)}\n"
        f"🌐 {escape(tenant.web_url)}\n"
        f"👤 {escape(owner.full_name)}, {escape(owner.phone)}"
    )
    if tenant.moderation_note:
        text += f"\n↩️ Oldingi sabab: {escape(tenant.moderation_note)}"
    await _send(get_settings().platform_admin_ids, text, keyboard(tenant_id))


async def decided(tenant_id: UUID) -> None:
    """Natijani botni ulagan do'kon egalariga yuboradi (panelda ham ko'rinadi)."""
    async with SessionLocal() as session:
        tenant = await session.get(Tenant, tenant_id)
        chats = [
            u.platform_telegram_id
            for u in await session.scalars(
                select(User).where(User.tenant_id == tenant_id, User.platform_telegram_id.is_not(None))
            )
            if u.is_owner
        ]
    if tenant.moderation == Moderation.APPROVED:
        text = f"✅ <b>{escape(tenant.name)}</b> tasdiqlandi."
    else:
        text = f"❌ <b>{escape(tenant.name)}</b> rad etildi.\n{escape(tenant.moderation_note or '')}"
    await _send(chats, text)
