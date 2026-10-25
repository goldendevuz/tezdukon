"""
§14.3 Provayder abstraksiyasi.

Har bir provayder bir xil interfeysni amalga oshiradi. Hozircha faqat
`SandboxProvider` bor — u tashqi HTTP chaqiruvsiz to'lovni simulyatsiya qiladi.
Real Payme/Click/Uzum integratsiyasi shu interfeysni implement qilib,
`get_provider()` da ro'yxatdan o'tkaziladi; qolgan kod o'zgarmaydi.
"""

import hashlib
import hmac
import secrets
from decimal import Decimal

from django.conf import settings

from apps.gateway.models import GatewayProvider


class BaseProvider:
    code: str

    #: Komissiya foizi (sandbox uchun taxminiy)
    commission_percent = Decimal("0")

    def create_checkout(self, transaction) -> str:
        """To'lov havolasini qaytaradi."""
        raise NotImplementedError

    def commission_for(self, amount: Decimal) -> Decimal:
        return (amount * self.commission_percent / Decimal("100")).quantize(Decimal("0.01"))

    def verify_signature(self, payload: dict, signature: str) -> bool:
        """Webhook imzosini tekshiradi."""
        raise NotImplementedError

    def sign(self, payload_str: str) -> str:
        secret = getattr(settings, "GATEWAY_SANDBOX_SECRET", "sandbox-secret")
        return hmac.new(secret.encode(), payload_str.encode(), hashlib.sha256).hexdigest()


class SandboxProvider(BaseProvider):
    """
    Sandbox: real provayder o'rniga ishlaydi.
    - `create_checkout` platformaning o'z 'to'lov sahifasi' havolasini beradi.
    - Webhook imzosi HMAC-SHA256 (umumiy maxfiy kalit) bilan tekshiriladi.
    """

    def __init__(self, code: str, commission_percent: Decimal = Decimal("0")):
        self.code = code
        self.commission_percent = commission_percent

    def create_checkout(self, transaction) -> str:
        base = getattr(settings, "GATEWAY_SANDBOX_BASE_URL", "http://localhost")
        token = secrets.token_urlsafe(8)
        return f"{base}/pay/sandbox/{self.code.lower()}/{transaction.order_id}?t={token}"

    def verify_signature(self, payload: dict, signature: str) -> bool:
        # Sandbox: imzo bo'lmasa ham qabul qilinadi (dev qulayligi uchun),
        # lekin berilgan bo'lsa to'g'ri bo'lishi shart.
        if not signature:
            return True
        import json

        expected = self.sign(json.dumps(payload, sort_keys=True, separators=(",", ":")))
        return hmac.compare_digest(expected, signature)


#: Sandbox komissiyalari (taxminiy real qiymatlarga yaqin)
_COMMISSIONS = {
    GatewayProvider.PAYME: Decimal("1.0"),
    GatewayProvider.CLICK: Decimal("1.2"),
    GatewayProvider.UZUM: Decimal("1.5"),
}


def get_provider(provider_code: str) -> BaseProvider:
    if provider_code not in GatewayProvider.values:
        raise ValueError(f"Noma'lum provayder: {provider_code}")
    return SandboxProvider(provider_code, _COMMISSIONS.get(provider_code, Decimal("0")))
