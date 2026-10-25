"""Dars jadvali va hodisalar modeli."""

from django.db import models


class LessonStatus(models.TextChoices):
    SCHEDULED = "SCHEDULED", "Rejalashtirilgan"
    COMPLETED = "COMPLETED", "O'tildi"
    CANCELED = "CANCELED", "Bekor qilindi"
    RESCHEDULED = "RESCHEDULED", "Qayta rejalashtirildi"


class LessonInstance(models.Model):
    """Har bir darsning alohida instansiyasi — joriy holat uchun."""

    group = models.ForeignKey(
        "groups.Group",
        on_delete=models.CASCADE,
        related_name="lessons",
        db_index=True,
    )
    teacher = models.ForeignKey(
        "users.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="lessons",
    )
    # O'rinbosar o'qituvchi
    substitute_teacher = models.ForeignKey(
        "users.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="substitute_lessons",
    )
    branch = models.ForeignKey(
        "branches.Branch",
        on_delete=models.CASCADE,
        related_name="lessons",
        db_index=True,
    )
    room = models.CharField(max_length=50, blank=True)

    lesson_date = models.DateField(db_index=True)
    start_time = models.TimeField()
    end_time = models.TimeField()

    status = models.CharField(
        max_length=20, choices=LessonStatus.choices, default=LessonStatus.SCHEDULED, db_index=True
    )

    cancel_reason = models.TextField(blank=True)
    topic = models.CharField(max_length=300, blank=True, help_text="Dars mavzusi")
    homework = models.TextField(blank=True)
    notes = models.TextField(blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Dars"
        verbose_name_plural = "Darslar"
        ordering = ["lesson_date", "start_time"]
        indexes = [
            models.Index(fields=["group", "lesson_date"]),
            models.Index(fields=["branch", "lesson_date"]),
            models.Index(fields=["teacher", "lesson_date"]),
            models.Index(fields=["status"]),
        ]

    def __str__(self):
        return f"{self.group} — {self.lesson_date} {self.start_time}"
