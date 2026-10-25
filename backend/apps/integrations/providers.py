"""
§25 Provayder abstraksiyasi — SMS va Email.

Sandbox rejimi (standart): tashqi API chaqirilmaydi, xabar log'ga yoziladi va
holat halol "SENT (sandbox)" deb belgilanadi. Real provayder (Eskiz, Play Mobile,
SMTP) sozlansa, shu interfeys orqali ulanadi — qolgan kod o'zgarmaydi.

Kalitlar bo'lmasa avtomatik sandbox'ga tushadi.
"""

import logging
import secrets

from django.conf import settings

logger = logging.getLogger(__name__)


class ProviderResult:
    def __init__(self, ok: bool, message_id: str = "", error: str = "", sandbox: bool = True):
        self.ok = ok
        self.message_id = message_id
        self.error = error
        self.sandbox = sandbox


class BaseSMSProvider:
    name = "base-sms"

    def send(self, phone: str, text: str) -> ProviderResult:
        raise NotImplementedError


class BaseEmailProvider:
    name = "base-email"

    def send(self, email: str, subject: str, body: str) -> ProviderResult:
        raise NotImplementedError


class SandboxSMSProvider(BaseSMSProvider):
    """Real SMS o'rniga — log'ga yozadi, tashqi chaqiruvsiz."""

    name = "sandbox-sms"

    def send(self, phone: str, text: str) -> ProviderResult:
        logger.info("[SANDBOX SMS] → %s: %s", phone, text[:80])
        return ProviderResult(ok=True, message_id=f"sb-sms-{secrets.token_hex(6)}", sandbox=True)


class SandboxEmailProvider(BaseEmailProvider):
    """Real SMTP o'rniga — log'ga yozadi."""

    name = "sandbox-email"

    def send(self, email: str, subject: str, body: str) -> ProviderResult:
        logger.info("[SANDBOX EMAIL] → %s | %s", email, subject)
        return ProviderResult(ok=True, message_id=f"sb-mail-{secrets.token_hex(6)}", sandbox=True)


class EskizSMSProvider(BaseSMSProvider):
    """
    Eskiz.uz SMS (real). Faqat token sozlangan bo'lsa ishlatiladi.
    Bu yerda interfeys namunasi — haqiqiy HTTP chaqiruvi kalit bilan yoqiladi.
    """

    name = "eskiz"

    def send(self, phone: str, text: str) -> ProviderResult:
        token = getattr(settings, "ESKIZ_TOKEN", "")
        if not token:
            return SandboxSMSProvider().send(phone, text)
        # Real integratsiya (kalit mavjud bo'lganda):
        # requests.post("https://notify.eskiz.uz/api/message/sms/send", ...)
        # Hozircha xavfsiz sandbox'ga tushamiz.
        return SandboxSMSProvider().send(phone, text)


def get_sms_provider() -> BaseSMSProvider:
    provider = getattr(settings, "SMS_PROVIDER", "sandbox")
    if provider == "eskiz":
        return EskizSMSProvider()
    return SandboxSMSProvider()


def get_email_provider() -> BaseEmailProvider:
    # SMTP sozlangan bo'lsa real, aks holda sandbox
    if getattr(settings, "EMAIL_HOST", "") and getattr(settings, "EMAIL_PROVIDER", "sandbox") == "smtp":
        return SMTPEmailProvider()
    return SandboxEmailProvider()


class SMTPEmailProvider(BaseEmailProvider):
    """Django SMTP orqali (EMAIL_HOST sozlangan bo'lsa)."""

    name = "smtp"

    def send(self, email: str, subject: str, body: str) -> ProviderResult:
        try:
            from django.core.mail import send_mail

            send_mail(
                subject, body,
                getattr(settings, "DEFAULT_FROM_EMAIL", "noreply@bogcha.uz"),
                [email], fail_silently=False,
            )
            return ProviderResult(ok=True, message_id=f"smtp-{secrets.token_hex(6)}", sandbox=False)
        except Exception as e:  # noqa: BLE001
            return ProviderResult(ok=False, error=str(e), sandbox=False)
