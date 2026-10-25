"""Telegram Bot modellari — linking va profil."""

import secrets
from django.db import models
from django.utils import timezone


class TelegramProfile(models.Model):
    user = models.OneToOneField(
        "users.User",
        on_delete=models.CASCADE,
        related_name="telegram_profile",
    )
    telegram_id = models.BigIntegerField(unique=True, db_index=True)
    username = models.CharField(max_length=100, blank=True)
    first_name = models.CharField(max_length=100, blank=True)
    phone = models.CharField(max_length=20, blank=True)
    is_verified = models.BooleanField(default=True)
    linked_at = models.DateTimeField(auto_now_add=True)
    last_seen_at = models.DateTimeField(null=True, blank=True)
    language_code = models.CharField(max_length=10, default="uz")

    class Meta:
        verbose_name = "Telegram profili"
        verbose_name_plural = "Telegram profillari"
        indexes = [models.Index(fields=["telegram_id"])]

    def __str__(self):
        return f"{self.user} — @{self.username or self.telegram_id}"


class TelegramLinkCode(models.Model):
    """Bir martalik linking kodi — web'da yaratiladi, botda ishlatiladi."""

    user = models.ForeignKey(
        "users.User",
        on_delete=models.CASCADE,
        related_name="link_codes",
    )
    code = models.CharField(max_length=20, unique=True, db_index=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    is_used = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Telegram link kodi"
        verbose_name_plural = "Telegram link kodlari"

    def __str__(self):
        return f"{self.user} — {self.code}"

    @classmethod
    def generate(cls, user, expires_minutes=30):
        code = secrets.token_urlsafe(10)[:12].upper()
        expires_at = timezone.now() + timezone.timedelta(minutes=expires_minutes)
        # Avvalgi ishlatilmagan kodlarni bekor qilish
        cls.objects.filter(user=user, is_used=False).delete()
        return cls.objects.create(user=user, code=code, expires_at=expires_at)

    @property
    def is_valid(self):
        return not self.is_used and timezone.now() < self.expires_at


class BotCommandLog(models.Model):
    """Bot buyruqlarini log qilish — monitoring uchun."""

    telegram_id = models.BigIntegerField(db_index=True)
    command = models.CharField(max_length=100)
    success = models.BooleanField(default=True)
    error_message = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        verbose_name = "Bot buyruq logi"
        ordering = ["-created_at"]
