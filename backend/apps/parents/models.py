"""Ota-ona (Parent) modeli."""

from django.db import models


class Parent(models.Model):
    user = models.OneToOneField(
        "users.User",
        on_delete=models.CASCADE,
        related_name="parent_profile",
        null=True,
        blank=True,
    )
    full_name = models.CharField(max_length=200)
    phone = models.CharField(max_length=20, db_index=True)
    secondary_phone = models.CharField(max_length=20, blank=True)
    address = models.TextField(blank=True)
    telegram_chat_id = models.BigIntegerField(null=True, blank=True, db_index=True)
    telegram_username = models.CharField(max_length=100, blank=True)

    # Notification preferences
    notify_attendance = models.BooleanField(default=True)
    notify_payment = models.BooleanField(default=True)
    notify_debt = models.BooleanField(default=True)
    notify_teacher_message = models.BooleanField(default=True)
    telegram_enabled = models.BooleanField(default=True)

    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Ota-ona"
        verbose_name_plural = "Ota-onalar"
        ordering = ["full_name"]
        indexes = [
            models.Index(fields=["phone"]),
            models.Index(fields=["telegram_chat_id"]),
        ]

    def __str__(self):
        return f"{self.full_name} ({self.phone})"

    @property
    def has_telegram(self):
        return bool(self.telegram_chat_id)
