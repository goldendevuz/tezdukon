"""
Tezdukon kassasi — vaqtinchalik qulaylik: birinchi muvaffaqiyatli onlayn to'lovdan boshlab
`PLATFORM_GRACE_DAYS` kun. Muddat tugagach o'z kassasini ulamagan do'konda onlayn to'lov o'chadi.
Egasi boshida, 3 va 1 kun qolganda hamda tugaganda ogohlantiriladi.
"""

import asyncio
import logging
from datetime import UTC, datetime
from html import escape
from math import ceil

from aiogram.exceptions import TelegramAPIError
from sqlalchemy import or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.bot.runtime import get_bot, tenant_bot
from app.core.config import get_settings
from app.core.db import SessionLocal
from app.models import Role, Tenant, User
from app.services.hr import tz_of

log = logging.getLogger(__name__)

#: Shuncha kun qolganda ogohlantiriladi (boshlang'ich xabardan keyin)
STAGES = (3, 1, 0)
CHECK_EVERY = 60 * 60


def days_left(tenant: Tenant, now: datetime | None = None) -> int:
    left = (tenant.platform_until - (now or datetime.now(UTC))).total_seconds()
    return max(0, ceil(left / 86400))


def stage_for(tenant: Tenant, now: datetime | None = None) -> int:
    """Hozir yuborilishi kerak bo'lgan bosqich: boshlang'ich (to'liq muddat), 3, 1 yoki 0 kun."""
    left = days_left(tenant, now)
    return next((s for s in sorted(STAGES) if left <= s), get_settings().platform_grace_days)


def message(tenant: Tenant, stage: int) -> str:
    until = tenant.platform_until.astimezone(tz_of(tenant)).strftime("%d.%m.%Y %H:%M")
    name = escape(tenant.name)
    if stage == 0:
        return (
            f"⛔ <b>{name}</b>: Tezdukon kassasi muddati tugadi, onlayn to'lov o'chdi.\n"
            "Yoqish uchun panel → Sozlamalar'da o'z inPAY kassangizni ulang. "
            "Yig'ilgan pul sizga o'tkazib beriladi."
        )
    return (
        f"⚠️ <b>{name}</b>: onlayn to'lov Tezdukon kassasi orqali {until} gacha ishlaydi.\n"
        "Uzilmasligi uchun panel → Sozlamalar'da o'z inPAY kassangizni ulang."
    )


async def _deliver(session: AsyncSession, tenant: Tenant, text: str) -> None:
    owners = [
        u
        for u in await session.scalars(
            select(User).where(User.tenant_id == tenant.id, User.is_active.is_(True))
        )
        if Role.OWNER in u.roles
    ]
    token = get_settings().platform_bot_token
    targets = [(get_bot(token), u.platform_telegram_id) for u in owners if token]
    if shop := tenant_bot(tenant):
        # Platforma botini ulamagan egaga do'kon botidan
        targets += [(shop, u.telegram_id) for u in owners if not (token and u.platform_telegram_id)]
    for bot, chat_id in targets:
        if not chat_id:
            continue
        try:
            await bot.send_message(chat_id, text)
        except TelegramAPIError:
            log.exception("grace warning failed tenant=%s", tenant.id)


async def warn_due(now: datetime | None = None) -> int:
    """Navbati kelgan ogohlantirishlarni yuboradi. Har bosqich bir marta."""
    sent = 0
    async with SessionLocal() as session:
        tenants = list(
            await session.scalars(
                select(Tenant).where(
                    Tenant.platform_since.is_not(None),
                    Tenant.inpay_api_key.is_(None),
                    or_(Tenant.platform_warned.is_(None), Tenant.platform_warned > 0),
                )
            )
        )
        for tenant in tenants:
            stage = stage_for(tenant, now)
            # Bosqichni avval band qilamiz: bir vaqtda ikki jarayon ikki marta yubormaydi
            claimed = await session.execute(
                update(Tenant)
                .where(
                    Tenant.id == tenant.id,
                    or_(Tenant.platform_warned.is_(None), Tenant.platform_warned > stage),
                )
                .values(platform_warned=stage)
                .execution_options(synchronize_session=False)
            )
            await session.commit()
            if claimed.rowcount:
                await _deliver(session, tenant, message(tenant, stage))
                sent += 1
    return sent


async def run() -> None:
    while True:
        try:
            await warn_due()
        except Exception:  # sikl bitta xatodan to'xtab qolmasin
            log.exception("grace check failed")
        await asyncio.sleep(CHECK_EVERY)
