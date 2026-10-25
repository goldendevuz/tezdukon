"""Kurs modeli."""

from django.db import models


class CourseFormat(models.TextChoices):
    OFFLINE = "OFFLINE", "Oflayn"
    ONLINE = "ONLINE", "Onlayn"


class Course(models.Model):
    # §2.2 Kurs katalogi tashkilot doirasida
    organization = models.ForeignKey(
        "organizations.Organization",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="courses",
        db_index=True,
    )
    name = models.CharField(max_length=200, db_index=True)
    description = models.TextField(blank=True)
    default_monthly_fee = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    duration_months = models.PositiveIntegerField(default=0, help_text="Kurs davomiyligi (oy)")
    format = models.CharField(
        max_length=10, choices=CourseFormat.choices, default=CourseFormat.OFFLINE, db_index=True
    )
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Kurs"
        verbose_name_plural = "Kurslar"
        ordering = ["name"]

    def __str__(self):
        return self.name
