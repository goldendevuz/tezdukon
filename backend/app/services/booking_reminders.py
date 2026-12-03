"""Navbatdan oldin mijozga Telegram eslatmasi (har navbatga bir marta)."""

import asyncio
import logging
from datetime import UTC, datetime, timedelta
from html import escape

from aiogram import Bot
from aiogram.exceptions import TelegramAPIError
from sqlalchemy import select, update

from app.bot.runtime import tenant_bot
from app.bot.texts import t
from app.core.db import SessionLocal
from app.models import Appointment, AppointmentStatus, BookingService, Customer, Tenant, User
from app.services.hr import tz_of

log = logging.getLogger(__name__)

#: Navbatga shuncha vaqt qolganda eslatiladi
REMIND_BEFORE = timedelta(hours=2)
CHECK_EVERY = 60


async def _send(bot: Bot, chat_id: int, text: str) -> None:
    await bot.send_message(chat_id, text)


async def remind_due(now: datetime | None = None) -> int:
    """Eslatish vaqti kelgan navbatlarga xabar yuboradi. Navbatni avval band qilamiz,
    shuning uchun bir vaqtda ikki jarayon ikki marta yubormaydi."""
    now = now or datetime.now(UTC)
    sent = 0
    async with SessionLocal() as session:
        due = list(
            await session.scalars(
                select(Appointment).where(
                    Appointment.status == AppointmentStatus.BOOKED,
                    Appointment.reminded_at.is_(None),
                    Appointment.starts_at > now,
                    Appointment.starts_at <= now + REMIND_BEFORE,
                    # Navbat eslatma oynasida olingan bo'lsa, mijoz buni allaqachon biladi
                    Appointment.created_at <= Appointment.starts_at - REMIND_BEFORE,
                )
            )
        )
        for appt in due:
            claimed = await session.execute(
                update(Appointment)
                .where(Appointment.id == appt.id, Appointment.reminded_at.is_(None))
                .values(reminded_at=now)
                .execution_options(synchronize_session=False)
            )
            await session.commit()
            if not claimed.rowcount:
                continue
            tenant = await session.get(Tenant, appt.tenant_id)
            customer = await session.get(Customer, appt.customer_id)
            bot = tenant_bot(tenant) if tenant and tenant.is_active else None
            if bot is None or customer is None or not customer.telegram_id:
                continue
            service = await session.get(BookingService, appt.service_id)
            barber = await session.get(User, appt.staff_id)
            text = t(
                "booking_reminder",
                customer.locale,
                shop=escape(tenant.name),
                time=appt.starts_at.astimezone(tz_of(tenant)).strftime("%H:%M"),
                service=escape(service.name if service else ""),
                barber=escape(barber.full_name if barber else ""),
            )
            try:
                await _send(bot, customer.telegram_id, text)
                sent += 1
            except TelegramAPIError:
                log.exception("booking reminder failed appointment=%s", appt.id)
    return sent


async def run() -> None:
    while True:
        try:
            await remind_due()
        except Exception:  # sikl bitta xatodan to'xtab qolmasin
            log.exception("booking reminders failed")
        await asyncio.sleep(CHECK_EVERY)
