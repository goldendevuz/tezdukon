"""Notification yuborish servislari."""

import logging
from typing import Optional

from django.conf import settings
from django.utils import timezone

from apps.notifications.models import (
    Notification,
    NotificationChannel,
    NotificationPriority,
    NotificationStatus,
    NotificationType,
)

logger = logging.getLogger(__name__)


def create_notification(
    *,
    user,
    title: str,
    message: str,
    notification_type: str,
    channel: str = NotificationChannel.SYSTEM,
    priority: str = NotificationPriority.NORMAL,
    related_object=None,
) -> Notification:
    """Notification yaratadi — queue ga o'tkazadi."""
    from django.contrib.contenttypes.models import ContentType

    content_type = None
    object_id = None
    if related_object is not None:
        content_type = ContentType.objects.get_for_model(related_object)
        object_id = related_object.pk

    notification = Notification.objects.create(
        user=user,
        title=title,
        message=message,
        channel=channel,
        notification_type=notification_type,
        priority=priority,
        content_type=content_type,
        object_id=object_id,
        status=NotificationStatus.PENDING,
    )

    # Async yuborish
    from apps.notifications.tasks import process_notification_task
    from django.db import transaction

    transaction.on_commit(lambda: process_notification_task.delay(notification.id))

    return notification


def send_telegram_message(chat_id: int, text: str, parse_mode: str = "HTML") -> bool:
    """
    Telegram orqali xabar yuboradi.
    aiogram event loop tashqarisida sync ishlatish uchun httpx ishlatiladi.
    """
    import httpx

    token = settings.TELEGRAM_BOT_TOKEN
    if not token:
        logger.warning("TELEGRAM_BOT_TOKEN sozlanmagan")
        return False

    url = f"https://api.telegram.org/bot{token}/sendMessage"
    try:
        response = httpx.post(
            url,
            json={
                "chat_id": chat_id,
                "text": text,
                "parse_mode": parse_mode,
                "disable_web_page_preview": True,
            },
            timeout=10,
        )
        if response.status_code == 200:
            return True
        else:
            logger.error(f"Telegram API xato: {response.status_code} — {response.text}")
            return False
    except Exception as exc:
        logger.error(f"Telegram yuborishda xato: {exc}")
        return False


def mark_notification_sent(notification: Notification):
    notification.status = NotificationStatus.SENT
    notification.sent_at = timezone.now()
    notification.save(update_fields=["status", "sent_at"])


def mark_notification_failed(notification: Notification, error: str):
    notification.status = NotificationStatus.FAILED
    notification.error_message = error
    notification.retry_count += 1
    notification.save(update_fields=["status", "error_message", "retry_count"])


def is_quiet_hours() -> bool:
    """Quiet hours tekshiruvi — tunda notification yuborilmasin."""
    now_hour = timezone.localtime().hour
    start = settings.NOTIFICATION_QUIET_HOURS_START
    end = settings.NOTIFICATION_QUIET_HOURS_END

    if start > end:
        return now_hour >= start or now_hour < end
    return start <= now_hour < end


def send_payment_receipt(payment) -> bool:
    """To'lov chekini ota-onaga yuboradi."""
    parent = payment.student.parent
    if not parent or not parent.telegram_chat_id:
        return False

    if not parent.notify_payment or not parent.telegram_enabled:
        return False

    student = payment.student
    text = (
        f"✅ <b>To'lov qabul qilindi</b>\n\n"
        f"👤 O'quvchi: {student.full_name}\n"
        f"💰 Miqdor: {payment.amount:,.0f} so'm\n"
        f"📅 Oy: {payment.payment_month}/{payment.payment_year}\n"
        f"💳 Usul: {payment.get_method_display()}\n"
        f"🧾 Chek №: {payment.receipt_number}\n"
        f"📍 Filial: {payment.branch.name}\n"
        f"\nRahmat!"
    )

    return send_telegram_message(parent.telegram_chat_id, text)


def send_debt_reminder(student, debt_amount) -> bool:
    """Qarz eslatmasini ota-onaga yuboradi."""
    parent = student.parent
    if not parent or not parent.telegram_chat_id:
        return False

    if not parent.notify_debt or not parent.telegram_enabled:
        return False

    text = (
        f"⚠️ <b>Qarzdorlik haqida eslatma</b>\n\n"
        f"👤 O'quvchi: {student.full_name}\n"
        f"💳 Guruh: {student.group.name if student.group else '—'}\n"
        f"💰 Qarz miqdori: {debt_amount:,.0f} so'm\n\n"
        f"Iltimos, to'lovni amalga oshiring."
    )

    return send_telegram_message(parent.telegram_chat_id, text)


def send_absence_notification(attendance) -> bool:
    """O'quvchi kelmasa ota-onaga xabar."""
    student = attendance.student
    parent = student.parent

    if not parent or not parent.telegram_chat_id:
        return False

    if not parent.notify_attendance or not parent.telegram_enabled:
        return False

    text = (
        f"❌ <b>Darsga kelmadi</b>\n\n"
        f"👤 O'quvchi: {student.full_name}\n"
        f"📅 Sana: {attendance.lesson_date.strftime('%d.%m.%Y')}\n"
        f"👨‍🏫 Guruh: {attendance.group.name}\n"
    )

    if attendance.reason:
        text += f"📝 Sabab: {attendance.reason}\n"

    return send_telegram_message(parent.telegram_chat_id, text)
