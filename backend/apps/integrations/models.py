"""
§25 Integratsiyalar — tashqi kanal (SMS/Email) yetkazish jurnali.

Har bir chiquvchi xabar DeliveryLog'ga yoziladi. Bu §30 mezoni №21 ni
qondiradi: provayder bermagan delivery statusi sun'iy yaratilmaydi —
sandbox rejimida holat halol "QUEUED/SENT (sandbox)" deb belgilanadi,
haqiqiy "DELIVERED" faqat provayder webhook'i kelganda qo'yiladi.
"""

from django.db import models


class DeliveryChannel(models.TextChoices):
    SMS = "SMS", "SMS"
    EMAIL = "EMAIL", "Email"


class DeliveryStatus(models.TextChoices):
    QUEUED = "QUEUED", "Navbatda"
    SENT = "SENT", "Yuborildi"
    DELIVERED = "DELIVERED", "Yetkazildi"
    FAILED = "FAILED", "Xato"


class DeliveryLog(models.Model):
    channel = models.CharField(max_length=10, choices=DeliveryChannel.choices)
    provider = models.CharField(max_length=40, verbose_name="Provayder")
    recipient = models.CharField(max_length=200, verbose_name="Qabul qiluvchi")
    subject = models.CharField(max_length=200, blank=True)
    body = models.TextField()

    status = models.CharField(
        max_length=20, choices=DeliveryStatus.choices,
        default=DeliveryStatus.QUEUED, db_index=True,
    )
    #: Provayder bergan xabar ID (idempotency / status sync uchun)
    provider_message_id = models.CharField(max_length=128, blank=True, db_index=True)
    error = models.CharField(max_length=300, blank=True)
    is_sandbox = models.BooleanField(default=True)

    #: Bog'langan bildirishnoma (agar bo'lsa)
    notification = models.ForeignKey(
        "notifications.Notification", on_delete=models.SET_NULL, null=True, blank=True,
        related_name="deliveries",
    )
    organization = models.ForeignKey(
        "organizations.Organization", on_delete=models.SET_NULL, null=True, blank=True,
        related_name="deliveries",
    )

    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Yetkazish jurnali"
        verbose_name_plural = "Yetkazish jurnallari"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["provider", "provider_message_id"],
                condition=models.Q(provider_message_id__gt=""),
                name="uniq_delivery_provider_msg",
            )
        ]

    def __str__(self):
        return f"{self.channel} → {self.recipient} ({self.get_status_display()})"
