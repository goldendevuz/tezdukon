"""Sartarosh belgilagan narx bo'yicha mijozga Telegram orqali hisob yuborish."""

import logging
from html import escape

from aiogram.exceptions import TelegramAPIError
from sqlalchemy.ext.asyncio import AsyncSession

from app.bot.runtime import tenant_bot
from app.bot.texts import money, t
from app.models import Appointment, BookingService, Customer, Tenant, User
from app.services import booking_reminders

log = logging.getLogger(__name__)


async def send_invoice(session: AsyncSession, appt: Appointment) -> bool:
    """Hisobni yuboradi. Mijoz Telegramda bo'lmasa yoki xabar ketmasa False."""
    tenant = await session.get(Tenant, appt.tenant_id)
    customer = await session.get(Customer, appt.customer_id)
    bot = tenant_bot(tenant) if tenant else None
    if bot is None or customer is None or not customer.telegram_id:
        return False
    service = await session.get(BookingService, appt.service_id)
    barber = await session.get(User, appt.staff_id)
    text = t(
        "booking_invoice",
        customer.locale,
        shop=escape(tenant.name),
        service=escape(service.name if service else ""),
        barber=escape(barber.full_name if barber else ""),
        amount=money(appt.price),
    )
    try:
        await booking_reminders._send(bot, customer.telegram_id, text)
    except TelegramAPIError:
        log.exception("booking invoice failed appointment=%s", appt.id)
        return False
    return True
