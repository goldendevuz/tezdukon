"""
§14.3 To'lov shlyuzlari — Payme / Click / Uzum (sandbox rejimi).

Bu modul haqiqiy provayder o'rniga sandbox simulyator bilan ishlaydi:
merchant hisobi bo'lmagan holda ham to'liq oqim (link → webhook → to'lov →
refund) sinaladi. Ishlab chiqishga tayyor bo'lganda `SandboxProvider` real
provayder bilan almashtiriladi — model va webhook interfeysi o'zgarmaydi.

Idempotency (§30 mezon №19): bir provider_transaction_id bo'yicha takroriy
webhook yangi to'lov yaratmaydi — mavjud tranzaksiya qaytariladi.
"""

from decimal import Decimal

from django.conf import settings
from django.db import models


class GatewayProvider(models.TextChoices):
    PAYME = "PAYME", "Payme"
    CLICK = "CLICK", "Click"
    UZUM = "UZUM", "Uzum"


class TransactionState(models.TextChoices):
    CREATED = "CREATED", "Yaratildi"
    PENDING = "PENDING", "Kutilmoqda"
    PAID = "PAID", "Muvaffaqiyatli"
    CANCELED = "CANCELED", "Bekor qilindi"
    REFUNDED = "REFUNDED", "Qaytarildi"
    PARTIALLY_REFUNDED = "PARTIALLY_REFUNDED", "Qisman qaytarildi"
    FAILED = "FAILED", "Rad etildi"


#: Yakuniy (o'zgarmaydigan) holatlar
TERMINAL_STATES = (TransactionState.CANCELED, TransactionState.FAILED)


class PaymentTransaction(models.Model):
    """
    Shlyuz tranzaksiyasi. Ota-onaga beriladigan individual to'lov havolasi
    (§14.3 "To'lov havolasi") va provayder webhooklari shu obyekt orqali kechadi.
    """

    provider = models.CharField(
        max_length=20, choices=GatewayProvider.choices, verbose_name="Provayder",
    )

    invoice = models.ForeignKey(
        "billing.Invoice", on_delete=models.PROTECT, related_name="transactions",
        verbose_name="Hisob-faktura",
    )
    student = models.ForeignKey(
        "students.Student", on_delete=models.PROTECT, related_name="gateway_transactions",
    )
    amount = models.DecimalField(max_digits=14, decimal_places=2, verbose_name="Summa")

    state = models.CharField(
        max_length=20, choices=TransactionState.choices,
        default=TransactionState.CREATED, db_index=True, verbose_name="Holat",
    )

    #: Bizning noyob buyurtma raqamimiz (provayderga yuboriladi)
    order_id = models.CharField(max_length=64, unique=True, db_index=True)

    #: Provayder bergan tranzaksiya ID — idempotency kaliti
    provider_transaction_id = models.CharField(
        max_length=128, blank=True, db_index=True,
    )

    commission = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0"))
    refunded_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0"))

    #: Yaratilgan Payment yozuvi (webhook 'paid' bo'lganda)
    payment = models.OneToOneField(
        "payments.Payment", on_delete=models.SET_NULL, null=True, blank=True,
        related_name="gateway_transaction",
    )

    #: Sandbox uchun — to'lov havolasi
    pay_url = models.URLField(blank=True)

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name="+",
    )
    paid_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Shlyuz tranzaksiyasi"
        verbose_name_plural = "Shlyuz tranzaksiyalari"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["provider", "provider_transaction_id"],
                condition=models.Q(provider_transaction_id__gt=""),
                name="uniq_provider_txn_id",
            )
        ]

    def __str__(self):
        return f"{self.provider} {self.order_id} — {self.get_state_display()}"

    @property
    def refundable_amount(self) -> Decimal:
        return max(Decimal("0"), self.amount - self.refunded_amount)


class WebhookEvent(models.Model):
    """
    Kelgan har bir webhook xom holda saqlanadi (audit + idempotency tekshiruvi).
    Bir xil (provider, event_id) ikkinchi marta kelsa qayta ishlanmaydi.
    """

    provider = models.CharField(max_length=20, choices=GatewayProvider.choices)
    event_id = models.CharField(max_length=128, db_index=True)
    transaction = models.ForeignKey(
        PaymentTransaction, on_delete=models.SET_NULL, null=True, blank=True,
        related_name="webhook_events",
    )
    payload = models.JSONField(default=dict)
    processed = models.BooleanField(default=False)
    result_note = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Webhook hodisasi"
        verbose_name_plural = "Webhook hodisalari"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["provider", "event_id"], name="uniq_webhook_provider_event",
            )
        ]

    def __str__(self):
        return f"{self.provider}:{self.event_id}"
