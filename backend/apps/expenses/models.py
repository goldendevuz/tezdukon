"""Xarajat (Expense) modeli."""

from django.db import models


class ExpenseCategory(models.TextChoices):
    SALARY = "SALARY", "Oylik maosh"
    RENT = "RENT", "Ijara"
    UTILITIES = "UTILITIES", "Kommunal"
    MARKETING = "MARKETING", "Marketing"
    EQUIPMENT = "EQUIPMENT", "Jihozlar"
    TAX = "TAX", "Soliq"
    REPAIR = "REPAIR", "Ta'mirlash"
    INTERNET = "INTERNET", "Internet"
    FOOD = "FOOD", "Oziq-ovqat"
    TRANSPORT = "TRANSPORT", "Transport"
    SOFTWARE = "SOFTWARE", "Dasturiy ta'minot"
    OTHER = "OTHER", "Boshqa"


class ExpenseStatus(models.TextChoices):
    DRAFT = "DRAFT", "Qoralama"
    APPROVED = "APPROVED", "Tasdiqlangan"
    PAID = "PAID", "To'langan"
    CANCELED = "CANCELED", "Bekor qilingan"


class Expense(models.Model):
    branch = models.ForeignKey(
        "branches.Branch",
        on_delete=models.PROTECT,
        related_name="expenses",
        db_index=True,
    )
    category = models.CharField(max_length=20, choices=ExpenseCategory.choices, db_index=True)
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    date = models.DateField(db_index=True)
    description = models.TextField()
    status = models.CharField(max_length=20, choices=ExpenseStatus.choices, default=ExpenseStatus.DRAFT, db_index=True)

    vendor = models.CharField(max_length=200, blank=True)
    attachment = models.FileField(upload_to="expense_docs/", null=True, blank=True)

    # Payroll bilan bog'liq bo'lsa
    salary = models.ForeignKey(
        "payroll.Salary",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="expense_entries",
    )

    created_by = models.ForeignKey(
        "users.User", on_delete=models.PROTECT, related_name="created_expenses"
    )
    approved_by = models.ForeignKey(
        "users.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="approved_expenses"
    )
    approved_at = models.DateTimeField(null=True, blank=True)
    paid_by = models.ForeignKey(
        "users.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="paid_expenses"
    )
    paid_at = models.DateTimeField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Xarajat"
        verbose_name_plural = "Xarajatlar"
        ordering = ["-date"]
        indexes = [
            models.Index(fields=["branch", "date"]),
            models.Index(fields=["category"]),
            models.Index(fields=["status"]),
        ]

    def __str__(self):
        return f"{self.branch} — {self.get_category_display()} — {self.amount}"

    def delete(self, *args, **kwargs):
        raise PermissionError("Xarajatni o'chirish taqiqlangan. CANCELED holatga o'tkazing.")
