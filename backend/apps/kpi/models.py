"""KPI modeli — har bir xodim turi uchun."""

from django.db import models


class KPIRecord(models.Model):
    employee = models.ForeignKey(
        "employees.Employee",
        on_delete=models.CASCADE,
        related_name="kpi_records",
        db_index=True,
    )
    period_month = models.PositiveIntegerField(db_index=True)
    period_year = models.PositiveIntegerField(db_index=True)

    metric_code = models.CharField(max_length=50, help_text="Masalan: ATTENDANCE_RATE")
    metric_name = models.CharField(max_length=200)
    target_value = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    actual_value = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    score = models.DecimalField(max_digits=5, decimal_places=2, default=0, help_text="0-100 ball")
    weight = models.DecimalField(max_digits=5, decimal_places=2, default=1, help_text="Vazn koeffitsienti")
    calculated_amount = models.DecimalField(
        max_digits=14, decimal_places=2, default=0, help_text="Bonus miqdori"
    )

    is_manual_override = models.BooleanField(default=False)
    override_reason = models.TextField(blank=True)
    overridden_by = models.ForeignKey(
        "users.User", on_delete=models.SET_NULL, null=True, blank=True
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "KPI yozuv"
        verbose_name_plural = "KPI yozuvlar"
        unique_together = [("employee", "period_month", "period_year", "metric_code")]
        indexes = [
            models.Index(fields=["employee", "period_year", "period_month"]),
        ]

    def __str__(self):
        return f"{self.employee} — {self.metric_code} — {self.period_month}/{self.period_year}"
