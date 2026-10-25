"""
To'lov (Payment) Ledger modeli.
Muhim qoidalar:
- Payment delete qilinmaydi — CANCELED holatga o'tkaziladi
- Debt qo'lda yozilmaydi — service orqali hisoblanadi
- Har bir payment audit log bilan birga yoziladi
"""

from django.db import models


class PaymentMethod(models.TextChoices):
    CASH = "CASH", "Naqd"
    CARD = "CARD", "Karta"
    BANK_TRANSFER = "BANK", "Bank o'tkazmasi"
    CLICK = "CLICK", "Click"
    PAYME = "PAYME", "Payme"
    UZUM = "UZUM", "Uzum"
    OTHER = "OTHER", "Boshqa"


class PaymentStatus(models.TextChoices):
    PENDING = "PENDING", "Kutilmoqda"
    CONFIRMED = "CONFIRMED", "Tasdiqlangan"
    CANCELED = "CANCELED", "Bekor qilingan"
    REFUNDED = "REFUNDED", "Qaytarilgan"


class Payment(models.Model):
    student = models.ForeignKey(
        "students.Student",
        on_delete=models.PROTECT,
        related_name="payments",
        db_index=True,
    )
    branch = models.ForeignKey(
        "branches.Branch",
        on_delete=models.PROTECT,
        related_name="payments",
        db_index=True,
    )
    group = models.ForeignKey(
        "groups.Group",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="payments",
    )

    amount = models.DecimalField(max_digits=14, decimal_places=2)

    # Qaysi oy uchun to'lov
    payment_month = models.PositiveIntegerField(db_index=True)  # 1-12
    payment_year = models.PositiveIntegerField(db_index=True)   # 2024

    payment_date = models.DateField(db_index=True)
    method = models.CharField(max_length=20, choices=PaymentMethod.choices, default=PaymentMethod.CASH)
    status = models.CharField(max_length=20, choices=PaymentStatus.choices, default=PaymentStatus.PENDING, db_index=True)

    receipt_number = models.CharField(max_length=50, unique=True, db_index=True)
    comment = models.TextField(blank=True)

    # Mas'uliyat zanjiri
    created_by = models.ForeignKey(
        "users.User", on_delete=models.PROTECT, related_name="created_payments"
    )
    confirmed_by = models.ForeignKey(
        "users.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="confirmed_payments"
    )
    canceled_by = models.ForeignKey(
        "users.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="canceled_payments"
    )
    canceled_reason = models.TextField(blank=True)
    canceled_at = models.DateTimeField(null=True, blank=True)

    # Refund uchun
    refund_of = models.ForeignKey(
        "self", on_delete=models.SET_NULL, null=True, blank=True, related_name="refunds"
    )

    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "To'lov"
        verbose_name_plural = "To'lovlar"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["student", "payment_month", "payment_year"]),
            models.Index(fields=["branch", "payment_date"]),
            models.Index(fields=["status"]),
            models.Index(fields=["method"]),
            models.Index(fields=["receipt_number"]),
        ]

    def __str__(self):
        return f"{self.student} — {self.amount} ({self.payment_month}/{self.payment_year})"

    def delete(self, *args, **kwargs):
        # Payment o'chirilishini butunlay taqiqlash
        raise PermissionError(
            "To'lovni o'chirish taqiqlangan. Iltimos, CANCELED holatga o'tkazing."
        )


class DebtAdjustment(models.Model):
    """
    Qarzdorlik tuzatishi — "Kelgan darslar uchun hisoblash" natijasi.
    Alohida yozuv sifatida saqlanadi: joriy davr kutilgan summasini qatnashilgan
    darslar asosidagi summaga o'zgartiradi. Faqat bitta davr uchun amal qiladi,
    eski to'lovlar/oldingi oylarga ta'sir qilmaydi. is_active=False -> tiklangan.
    """

    KIND_ATTENDED = "ATTENDED"
    KIND_CHOICES = [(KIND_ATTENDED, "Kelgan darslar bo'yicha")]

    student = models.ForeignKey(
        "students.Student", on_delete=models.CASCADE, related_name="debt_adjustments", db_index=True
    )
    period_year = models.PositiveIntegerField(db_index=True)
    period_month = models.PositiveSmallIntegerField(db_index=True)
    kind = models.CharField(max_length=20, choices=KIND_CHOICES, default=KIND_ATTENDED)

    # Tafsilotlar (audit va ko'rsatish uchun)
    original_expected = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    adjusted_expected = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    held_lessons = models.PositiveIntegerField(default=0)
    attended_lessons = models.PositiveIntegerField(default=0)
    lesson_price = models.DecimalField(max_digits=14, decimal_places=2, default=0)

    reason = models.TextField(blank=True)
    is_active = models.BooleanField(default=True, db_index=True)
    created_by = models.ForeignKey(
        "users.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    reverted_at = models.DateTimeField(null=True, blank=True)
    reverted_by = models.ForeignKey(
        "users.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )

    class Meta:
        verbose_name = "Qarzdorlik tuzatishi"
        verbose_name_plural = "Qarzdorlik tuzatishlari"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["student", "period_year", "period_month", "is_active"]),
        ]

    def __str__(self):
        return f"{self.student_id} {self.period_month}/{self.period_year} → {self.adjusted_expected}"
