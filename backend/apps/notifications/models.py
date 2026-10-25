"""Notification tizimi modeli."""

from django.db import models
from django.contrib.contenttypes.fields import GenericForeignKey
from django.contrib.contenttypes.models import ContentType


class NotificationChannel(models.TextChoices):
    SYSTEM = "SYSTEM", "Tizim"
    TELEGRAM = "TELEGRAM", "Telegram"
    EMAIL = "EMAIL", "Email"
    SMS = "SMS", "SMS"
    PUSH = "PUSH", "Push"


class NotificationType(models.TextChoices):
    PAYMENT_RECEIPT = "PAYMENT_RECEIPT", "To'lov cheki"
    PAYMENT_REMINDER = "PAYMENT_REMINDER", "To'lov eslatmasi"
    DEBT_REMINDER = "DEBT_REMINDER", "Qarz eslatmasi"
    ATTENDANCE_MARKED = "ATTENDANCE_MARKED", "Davomat belgilandi"
    ATTENDANCE_MISSING = "ATTENDANCE_MISSING", "Davomat kiritilmagan"
    DAILY_REPORT = "DAILY_REPORT", "Kunlik hisobot"
    MEDICATION_GIVEN = "MEDICATION_GIVEN", "Dori berildi"
    MENU_PUBLISHED = "MENU_PUBLISHED", "Menyu e'lon qilindi"
    ALLERGY_ALERT = "ALLERGY_ALERT", "Allergiya ogohlantiruvi"
    MONTHLY_REPORT = "MONTHLY_REPORT", "Oylik hisobot"
    SALARY_CALCULATED = "SALARY_CALCULATED", "Maosh hisoblandi"
    SALARY_PAID = "SALARY_PAID", "Maosh to'landi"
    KPI_REPORT = "KPI_REPORT", "KPI hisoboti"
    LESSON_CANCELED = "LESSON_CANCELED", "Dars bekor qilindi"
    LESSON_RESCHEDULED = "LESSON_RESCHEDULED", "Dars qayta rejalashtirildi"
    SYSTEM_ALERT = "SYSTEM_ALERT", "Tizim xabardorlik"
    ADMIN_MESSAGE = "ADMIN_MESSAGE", "Admin xabari"
    PARENT_FEEDBACK = "PARENT_FEEDBACK", "Ota-ona fikri"


class NotificationPriority(models.TextChoices):
    LOW = "LOW", "Past"
    NORMAL = "NORMAL", "Oddiy"
    HIGH = "HIGH", "Yuqori"
    URGENT = "URGENT", "Shoshilinch"


class NotificationStatus(models.TextChoices):
    PENDING = "PENDING", "Kutilmoqda"
    SENT = "SENT", "Yuborildi"
    READ = "READ", "O'qildi"
    FAILED = "FAILED", "Xato"


class Notification(models.Model):
    user = models.ForeignKey(
        "users.User",
        on_delete=models.CASCADE,
        related_name="notifications",
        db_index=True,
    )
    title = models.CharField(max_length=300)
    message = models.TextField()

    channel = models.CharField(max_length=20, choices=NotificationChannel.choices, default=NotificationChannel.SYSTEM)
    notification_type = models.CharField(max_length=30, choices=NotificationType.choices, db_index=True)
    status = models.CharField(max_length=20, choices=NotificationStatus.choices, default=NotificationStatus.PENDING, db_index=True)
    priority = models.CharField(max_length=10, choices=NotificationPriority.choices, default=NotificationPriority.NORMAL)

    # Generic relation — qaysi object bilan bog'liq ekanligini belgilaydi
    content_type = models.ForeignKey(ContentType, on_delete=models.SET_NULL, null=True, blank=True)
    object_id = models.PositiveBigIntegerField(null=True, blank=True)
    related_object = GenericForeignKey("content_type", "object_id")

    read_at = models.DateTimeField(null=True, blank=True)
    sent_at = models.DateTimeField(null=True, blank=True)
    error_message = models.TextField(blank=True)
    retry_count = models.PositiveIntegerField(default=0)

    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        verbose_name = "Bildirishnoma"
        verbose_name_plural = "Bildirishnomalar"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["user", "status"]),
            models.Index(fields=["user", "read_at"]),
            models.Index(fields=["channel", "status"]),
            models.Index(fields=["notification_type"]),
        ]

    def __str__(self):
        return f"{self.user} — {self.title}"

    @property
    def is_read(self):
        return self.read_at is not None
