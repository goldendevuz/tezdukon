"""
§25 Yetkazish servisi — SMS/Email yuborish + jurnal.

Har yuborish DeliveryLog'ga yoziladi. Provayder javobiga qarab halol holat
qo'yiladi (sandbox → SENT (is_sandbox=True); real xato → FAILED).
"""

import logging

from apps.integrations.models import DeliveryChannel, DeliveryLog, DeliveryStatus
from apps.integrations.providers import get_email_provider, get_sms_provider

logger = logging.getLogger(__name__)


def send_sms(phone: str, text: str, *, notification=None, organization=None, organization_id=None) -> DeliveryLog:
    provider = get_sms_provider()
    log = DeliveryLog.objects.create(
        channel=DeliveryChannel.SMS, provider=provider.name, recipient=phone,
        body=text, status=DeliveryStatus.QUEUED, notification=notification,
        organization=organization, organization_id=organization_id if not organization else None,
    )
    result = provider.send(phone, text)
    _apply_result(log, result)
    return log


def send_email(email: str, subject: str, body: str, *, notification=None, organization=None, organization_id=None) -> DeliveryLog:
    provider = get_email_provider()
    log = DeliveryLog.objects.create(
        channel=DeliveryChannel.EMAIL, provider=provider.name, recipient=email,
        subject=subject, body=body, status=DeliveryStatus.QUEUED,
        notification=notification, organization=organization,
        organization_id=organization_id if not organization else None,
    )
    result = provider.send(email, subject, body)
    _apply_result(log, result)
    return log


def _apply_result(log: DeliveryLog, result):
    log.is_sandbox = result.sandbox
    log.provider_message_id = result.message_id
    if result.ok:
        # Sandbox: halol "SENT" (DELIVERED emas — buни faqat provayder webhook'i tasdiqlaydi)
        log.status = DeliveryStatus.SENT
    else:
        log.status = DeliveryStatus.FAILED
        log.error = result.error[:300]
    log.save(update_fields=["is_sandbox", "provider_message_id", "status", "error", "updated_at"])


def mark_delivered(provider: str, provider_message_id: str) -> bool:
    """§25 Provayder webhook'i — haqiqiy yetkazilish tasdiqlanganda."""
    log = DeliveryLog.objects.filter(
        provider=provider, provider_message_id=provider_message_id,
    ).first()
    if not log:
        return False
    log.status = DeliveryStatus.DELIVERED
    log.save(update_fields=["status", "updated_at"])
    return True
