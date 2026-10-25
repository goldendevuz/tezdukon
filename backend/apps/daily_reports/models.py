"""
§7.4 Kunlik jurnal (DailyReport) modeli.

Bloklar: Holat · Ovqat · Uyqu · Faoliyat · Gigiyena · Sog'liq · Media
Status oqimi: Qoralama → To'ldirilmoqda → Yuborildi → Ota-ona ko'rdi → Izoh qoldirdi
"""

from django.db import models


class ReportStatus(models.TextChoices):
    DRAFT = "DRAFT", "Qoralama"
    IN_PROGRESS = "IN_PROGRESS", "To'ldirilmoqda"
    SENT = "SENT", "Yuborildi"
    VIEWED = "VIEWED", "Ota-ona ko'rdi"
    COMMENTED = "COMMENTED", "Ota-ona izoh qoldirdi"


class Mood(models.TextChoices):
    HAPPY = "HAPPY", "Xursand"
    CALM = "CALM", "Xotirjam"
    TIRED = "TIRED", "Charchagan"
    UPSET = "UPSET", "Xafa"
    SICK = "SICK", "Kasal"


class Portion(models.TextChoices):
    NONE = "NONE", "Yemadi"
    PARTIAL = "PARTIAL", "Qisman yedi"
    FULL = "FULL", "To'liq yedi"


class SleepQuality(models.TextChoices):
    GOOD = "GOOD", "Yaxshi"
    RESTLESS = "RESTLESS", "Bezovta"
    NONE = "NONE", "Uxlamadi"


class DailyReport(models.Model):
    # ── Bog'lanishlar ──
    student = models.ForeignKey(
        "students.Student", on_delete=models.CASCADE,
        related_name="daily_reports", db_index=True,
    )
    group = models.ForeignKey(
        "groups.Group", on_delete=models.SET_NULL, null=True, blank=True,
        related_name="daily_reports",
    )
    branch = models.ForeignKey(
        "branches.Branch", on_delete=models.SET_NULL, null=True, blank=True,
        related_name="daily_reports", db_index=True,
    )
    report_date = models.DateField(db_index=True)

    status = models.CharField(
        max_length=20, choices=ReportStatus.choices,
        default=ReportStatus.DRAFT, db_index=True,
    )

    # ── Holat ──
    mood = models.CharField(max_length=10, choices=Mood.choices, blank=True)
    activity_level = models.PositiveSmallIntegerField(
        null=True, blank=True, help_text="Umumiy faollik 1-5"
    )
    general_comment = models.TextField(blank=True)

    # ── Ovqat ──
    breakfast = models.CharField(max_length=10, choices=Portion.choices, blank=True)
    lunch = models.CharField(max_length=10, choices=Portion.choices, blank=True)
    snack = models.CharField(max_length=10, choices=Portion.choices, blank=True)
    water_glasses = models.PositiveSmallIntegerField(null=True, blank=True)
    meal_note = models.TextField(blank=True)

    # ── Uyqu ──
    sleep_start = models.TimeField(null=True, blank=True)
    sleep_end = models.TimeField(null=True, blank=True)
    sleep_quality = models.CharField(max_length=10, choices=SleepQuality.choices, blank=True)

    # ── Faoliyat ──
    activities = models.TextField(blank=True, help_text="O'yin va mashg'ulotlar")
    learned_topic = models.CharField(max_length=300, blank=True)
    achievement = models.TextField(blank=True)

    # ── Gigiyena ──
    toilet_count = models.PositiveSmallIntegerField(null=True, blank=True)
    clothes_changed = models.BooleanField(default=False)
    hygiene_note = models.TextField(blank=True)

    # ── Sog'liq ──
    temperature = models.DecimalField(
        max_digits=4, decimal_places=1, null=True, blank=True, help_text="°C"
    )
    medication_given = models.CharField(max_length=300, blank=True)
    symptoms = models.TextField(blank=True)
    nurse_note = models.TextField(blank=True)

    # ── Media va tavsiya ──
    photo_urls = models.JSONField(default=list, blank=True)
    recommendation = models.TextField(blank=True, help_text="Ota-onaga tavsiya")

    # ── Ota-ona javobi ──
    parent_comment = models.TextField(blank=True)
    parent_commented_at = models.DateTimeField(null=True, blank=True)

    # ── Metadata ──
    created_by = models.ForeignKey(
        "users.User", on_delete=models.SET_NULL, null=True,
        related_name="created_daily_reports",
    )
    updated_by = models.ForeignKey(
        "users.User", on_delete=models.SET_NULL, null=True, blank=True,
        related_name="updated_daily_reports",
    )
    sent_at = models.DateTimeField(null=True, blank=True)
    viewed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Kunlik hisobot"
        verbose_name_plural = "Kunlik hisobotlar"
        ordering = ["-report_date"]
        constraints = [
            models.UniqueConstraint(
                fields=["student", "report_date"], name="uniq_daily_report_per_child_day"
            )
        ]
        indexes = [
            models.Index(fields=["group", "report_date"]),
            models.Index(fields=["branch", "report_date"]),
            models.Index(fields=["status"]),
        ]

    def __str__(self):
        return f"{self.student} — {self.report_date} ({self.get_status_display()})"

    @property
    def sleep_minutes(self) -> int | None:
        """Uyqu davomiyligi (daqiqa)."""
        if not self.sleep_start or not self.sleep_end:
            return None
        start = self.sleep_start.hour * 60 + self.sleep_start.minute
        end = self.sleep_end.hour * 60 + self.sleep_end.minute
        return end - start if end >= start else None

    @property
    def is_editable_by_staff(self) -> bool:
        """Ota-ona ko'rgandan keyin xodim tahrirlashi cheklanadi."""
        return self.status in (ReportStatus.DRAFT, ReportStatus.IN_PROGRESS)
