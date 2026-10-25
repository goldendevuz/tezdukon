"""
§19 Hujjatlar va fayllar.

Har bir fayl har qanday obyektga (bola, xodim, hisob-faktura, tibbiy tayinlov...)
generic FK orqali bog'lanadi. §19.3 metama'lumot to'liq saqlanadi.

Xavfsizlik (§19.4): tibbiy va shaxsiy hujjatlar `is_sensitive` bilan belgilanadi
va faqat maxsus ruxsatli xodim/tegishli ota-onaga ochiladi; har yuklab olish
auditga yoziladi; MIME va checksum saqlanadi (skan statusi bilan).
"""

from django.conf import settings
from django.contrib.contenttypes.fields import GenericForeignKey
from django.contrib.contenttypes.models import ContentType
from django.db import models


class DocumentType(models.TextChoices):
    BIRTH_CERTIFICATE = "BIRTH_CERTIFICATE", "Tug'ilganlik guvohnomasi"
    PARENT_DOCUMENT = "PARENT_DOCUMENT", "Ota-ona / vasiy hujjati"
    CONTRACT = "CONTRACT", "Shartnoma va ilovalar"
    MEDICAL_CERTIFICATE = "MEDICAL_CERTIFICATE", "Tibbiy ma'lumotnoma"
    VACCINATION_CARD = "VACCINATION_CARD", "Emlash kartasi"
    PAYMENT_RECEIPT = "PAYMENT_RECEIPT", "To'lov kvitansiyasi"
    STAFF_DOCUMENT = "STAFF_DOCUMENT", "Xodim hujjati"
    DIPLOMA = "DIPLOMA", "Diplom / sertifikat"
    ORDER = "ORDER", "Buyruq / ariza / rozilik"
    EXPENSE_CHECK = "EXPENSE_CHECK", "Xarajat cheki / invoice"
    OTHER = "OTHER", "Boshqa"


#: Standart maxfiy (§19.4 alohida permission) hujjat turlari
SENSITIVE_TYPES = (
    DocumentType.MEDICAL_CERTIFICATE,
    DocumentType.VACCINATION_CARD,
    DocumentType.BIRTH_CERTIFICATE,
    DocumentType.PARENT_DOCUMENT,
)


class ScanStatus(models.TextChoices):
    PENDING = "PENDING", "Tekshirilmoqda"
    CLEAN = "CLEAN", "Toza"
    INFECTED = "INFECTED", "Zararli"
    SKIPPED = "SKIPPED", "O'tkazib yuborilgan"


#: §19.2 Ruxsat etilgan MIME turlari
ALLOWED_MIME_TYPES = {
    "application/pdf": ".pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
    "text/csv": ".csv",
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/heic": ".heic",
}

#: §19.2 Maksimal fayl hajmi (tarif bo'yicha sozlanadi; hozircha standart)
MAX_FILE_SIZE = 20 * 1024 * 1024  # 20 MB


def document_upload_path(instance, filename):
    return f"documents/{instance.owner_type}/{instance.owner_id or 'unlinked'}/{filename}"


class Document(models.Model):
    file = models.FileField(upload_to=document_upload_path, verbose_name="Fayl")
    original_name = models.CharField(max_length=255, verbose_name="Asl nomi")
    document_type = models.CharField(
        max_length=30, choices=DocumentType.choices, verbose_name="Hujjat turi",
    )

    # §19.3 Bog'langan obyekt (generic)
    content_type = models.ForeignKey(
        ContentType, on_delete=models.CASCADE, null=True, blank=True,
    )
    object_id = models.PositiveIntegerField(null=True, blank=True)
    linked_object = GenericForeignKey("content_type", "object_id")

    #: Denormallashtirilgan — filtr va yo'l uchun (masalan "student", "employee")
    owner_type = models.CharField(max_length=40, blank=True, db_index=True)
    owner_id = models.PositiveIntegerField(null=True, blank=True, db_index=True)

    branch = models.ForeignKey(
        "branches.Branch", on_delete=models.SET_NULL, null=True, blank=True,
        related_name="documents",
    )

    # §19.3 Metama'lumot
    mime_type = models.CharField(max_length=100, blank=True)
    size_bytes = models.PositiveBigIntegerField(default=0)
    checksum = models.CharField(max_length=64, blank=True, db_index=True, verbose_name="SHA-256")
    expiry_date = models.DateField(null=True, blank=True, verbose_name="Amal qilish muddati")
    version = models.PositiveIntegerField(default=1)
    scan_status = models.CharField(
        max_length=20, choices=ScanStatus.choices, default=ScanStatus.PENDING,
    )
    is_sensitive = models.BooleanField(default=False, verbose_name="Maxfiy hujjat")
    is_archived = models.BooleanField(default=False, verbose_name="Arxivlangan")

    note = models.TextField(blank=True)

    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name="+",
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Hujjat"
        verbose_name_plural = "Hujjatlar"
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["owner_type", "owner_id"])]

    def __str__(self):
        return f"{self.get_document_type_display()} — {self.original_name}"

    @property
    def is_expired(self) -> bool:
        from django.utils import timezone

        return bool(self.expiry_date and self.expiry_date < timezone.localdate())


class DocumentDownload(models.Model):
    """§19.4 Yuklab olish auditi — har yuklab olish yoziladi."""

    document = models.ForeignKey(
        Document, on_delete=models.CASCADE, related_name="downloads",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="+",
    )
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    downloaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Hujjat yuklab olish"
        verbose_name_plural = "Hujjat yuklab olishlar"
        ordering = ["-downloaded_at"]

    def __str__(self):
        return f"{self.document_id} — {self.user_id} @ {self.downloaded_at:%d.%m.%Y %H:%M}"
