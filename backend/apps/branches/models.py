"""Branch / Filial modeli."""

from django.db import models


class BranchStatus(models.TextChoices):
    ACTIVE = "ACTIVE", "Faol"
    INACTIVE = "INACTIVE", "Nofaol"
    CLOSED = "CLOSED", "Yopilgan"


class Branch(models.Model):
    # §2.2 Tenant anchor — barcha domen obyektlari filial orqali tashkilotga tegishli
    organization = models.ForeignKey(
        "organizations.Organization",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="branches",
        db_index=True,
    )
    name = models.CharField(max_length=200, db_index=True)
    address = models.TextField()
    phone = models.CharField(max_length=20, blank=True)
    manager = models.ForeignKey(
        "users.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="managed_branches",
    )
    opening_date = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=BranchStatus.choices, default=BranchStatus.ACTIVE, db_index=True)
    capacity = models.PositiveIntegerField(default=0, help_text="Maksimal o'quvchilar soni")
    rent_amount = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    working_hours = models.CharField(max_length=100, blank=True, help_text="09:00 - 20:00")
    timezone = models.CharField(max_length=50, default="Asia/Tashkent")
    description = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Filial"
        verbose_name_plural = "Filiallar"
        ordering = ["name"]
        indexes = [
            models.Index(fields=["status"]),
            models.Index(fields=["name"]),
        ]

    def __str__(self):
        return self.name
