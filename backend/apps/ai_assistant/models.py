"""
§21 AI biznes yordamchi modellari.

Suhbat xotirasi foydalanuvchi doirasida (§21.7). Har javob qaysi ma'lumot va
davrga asoslanганини saqlaydi (§21.6 explainability). Tasdiq talab qiladigan
amallar (§21.5 daraja 2-3) `PendingAction` sifatida saqlanadi.
"""

from django.conf import settings
from django.db import models


class Conversation(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="ai_conversations",
    )
    title = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "AI suhbat"
        verbose_name_plural = "AI suhbatlar"
        ordering = ["-updated_at"]

    def __str__(self):
        return self.title or f"Suhbat #{self.pk}"


class MessageRole(models.TextChoices):
    USER = "USER", "Foydalanuvchi"
    ASSISTANT = "ASSISTANT", "AI"


class Message(models.Model):
    conversation = models.ForeignKey(
        Conversation, on_delete=models.CASCADE, related_name="messages",
    )
    role = models.CharField(max_length=12, choices=MessageRole.choices)
    content = models.TextField()

    # §21.6 Explainability metama'lumoti
    tool_used = models.CharField(max_length=60, blank=True)
    sources = models.JSONField(default=list, blank=True)
    period = models.CharField(max_length=100, blank=True)
    method_note = models.TextField(blank=True)
    is_estimate = models.BooleanField(default=False)

    # §21.6 Audit uchun — provider/rejim
    engine = models.CharField(max_length=40, blank=True)

    # §21.5 Agar bu javob tasdiqlanadigan amal taklif qilsa
    pending_action = models.ForeignKey(
        "PendingAction", on_delete=models.SET_NULL, null=True, blank=True, related_name="+",
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]

    def __str__(self):
        return f"{self.role}: {self.content[:40]}"


class ActionLevel(models.IntegerChoices):
    AUTO = 1, "Avtomatik"
    CONFIRM = 2, "Tasdiq bilan"
    FINAL_CONFIRM = 3, "Majburiy yakuniy tasdiq"
    FORBIDDEN = 4, "Taqiqlangan"


class ActionStatus(models.TextChoices):
    PENDING = "PENDING", "Tasdiq kutilmoqda"
    APPROVED = "APPROVED", "Tasdiqlandi va bajarildi"
    REJECTED = "REJECTED", "Rad etildi"


class PendingAction(models.Model):
    """
    §21.5 Tasdiqlanadigan AI amali (daraja 2-3).
    AI mustaqil bajarmaydi — foydalanuvchi tasdiqlagandan keyin bajariladi.
    """

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="ai_pending_actions",
    )
    action_type = models.CharField(max_length=60)
    level = models.IntegerField(choices=ActionLevel.choices)

    #: Amal preview'i — ta'sir doirasi (§21.6)
    description = models.TextField()
    preview = models.JSONField(default=dict)

    #: Bajarish uchun kerakli parametrlar
    payload = models.JSONField(default=dict)

    status = models.CharField(
        max_length=12, choices=ActionStatus.choices, default=ActionStatus.PENDING, db_index=True,
    )
    result_note = models.TextField(blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    resolved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "AI tasdiq amali"
        verbose_name_plural = "AI tasdiq amallari"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.action_type} ({self.get_status_display()})"
