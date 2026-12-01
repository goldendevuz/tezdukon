"""Platforma xabari: do'kon egalariga Tezdukon botidan xabar yuborish."""

import asyncio
import logging

from aiogram.exceptions import TelegramAPIError
from sqlalchemy import select

from app.bot import runtime
from app.core.config import get_settings
from app.core.db import SessionLocal
from app.models import Tenant, User

log = logging.getLogger(__name__)

#: Telegram chegarasi taxminan soniyasiga 30 ta xabar; zaxira bilan
DELAY_SECONDS = 0.05


async def owner_chats() -> list[int]:
    """Faol do'konlarning egalari (platforma boti bilan ulangan) Telegram chat ID lari."""
    async with SessionLocal() as session:
        rows = await session.execute(
            select(User, Tenant.is_active)
            .join(Tenant, Tenant.id == User.tenant_id)
            .where(User.platform_telegram_id.is_not(None), Tenant.is_active.is_(True))
        )
        chats = {user.platform_telegram_id for user, _ in rows if user.is_owner}
    return sorted(chats)


async def send(chats: list[int], text: str) -> int:
    """Xabarni yuboradi, muvaffaqiyatli yuborilganlar sonini qaytaradi."""
    token = get_settings().platform_bot_token
    if not token:
        log.warning("broadcast: PLATFORM_BOT_TOKEN yo'q")
        return 0
    bot = runtime.get_bot(token)
    sent = 0
    for chat_id in chats:
        try:
            await bot.send_message(chat_id, text)
            sent += 1
        except TelegramAPIError:
            log.exception("broadcast failed chat=%s", chat_id)
        await asyncio.sleep(DELAY_SECONDS)
    return sent
