"""
§14.1 Tarif va xizmatlar, §14.2 Hisob-fakturalar.

Moliyaviy nazorat (§14.7): hisob-faktura hard delete qilinmaydi. Bekor qilish,
qayta hisoblash va jarima alohida satrlar/statuslar orqali, audit bilan.
"""

from decimal import Decimal

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models


class BillingPeriod(models.TextChoices):
    DAILY = "DAILY", "Kunlik"
    WEEKLY = "WEEKLY", "Haftalik"
    MONTHLY = "MONTHLY", "Oylik"


class Tariff(models.Model):
    """§14.1 Asosiy tarif — bola oyiga qancha to'laydi."""

    name = models.CharField(max_length=120, verbose_name="Tarif nomi")
    branch = models.ForeignKey(
        "branches.Branch", on_delete=models.CASCADE, null=True, blank=True,
        related_name="tariffs", verbose_name="Filial",
        help_text="Bo'sh qoldirilsa — barcha filiallar uchun",
    )
    period = models.CharField(
        max_length=20, choices=BillingPeriod.choices, default=BillingPeriod.MONTHLY,
        verbose_name="Hisoblash davri",
    )
    price = models.DecimalField(
        max_digits=14, decimal_places=2, validators=[MinValueValidator(Decimal("0"))],
        verbose_name="Narxi",
    )
    late_fee_percent = models.DecimalField(
        max_digits=5, decimal_places=2, default=Decimal("0"),
        validators=[MinValueValidator(Decimal("0"))],
        verbose_name="Kechikish jarimasi (%)",
    )
    effective_from = models.DateField(verbose_name="Amal qilish boshlanishi")
    effective_to = models.DateField(null=True, blank=True, verbose_name="Amal qilish tugashi")
    is_active = models.BooleanField(default=True, verbose_name="Faol")

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Tarif"
        verbose_name_plural = "Tariflar"
        ordering = ["-effective_from", "name"]

    def __str__(self):
        return f"{self.name} — {self.price:,.0f} so'm"

    def is_effective_on(self, day) -> bool:
        if not self.is_active or self.effective_from > day:
            return False
        return self.effective_to is None or self.effective_to >= day


class ExtraService(models.Model):
    """§14.1 Qo'shimcha xizmat — ovqatlanish, transport, to'garak."""

    name = models.CharField(max_length=120, verbose_name="Xizmat nomi")
    branch = models.ForeignKey(
        "branches.Branch", on_delete=models.CASCADE, null=True, blank=True,
        related_name="extra_services", verbose_name="Filial",
    )
    price = models.DecimalField(
        max_digits=14, decimal_places=2, validators=[MinValueValidator(Decimal("0"))],
        verbose_name="Narxi",
    )
    period = models.CharField(
        max_length=20, choices=BillingPeriod.choices, default=BillingPeriod.MONTHLY,
        verbose_name="Hisoblash davri",
    )
    is_active = models.BooleanField(default=True, verbose_name="Faol")

    class Meta:
        verbose_name = "Qo'shimcha xizmat"
        verbose_name_plural = "Qo'shimcha xizmatlar"
        ordering = ["name"]

    def __str__(self):
        return f"{self.name} — {self.price:,.0f} so'm"


class StudentTariff(models.Model):
    """Bolaga biriktirilgan tarif. Tarix uchun ended_on ishlatiladi."""

    student = models.ForeignKey(
        "students.Student", on_delete=models.CASCADE, related_name="tariffs",
        verbose_name="Bola",
    )
    tariff = models.ForeignKey(
        Tariff, on_delete=models.PROTECT, related_name="assignments", verbose_name="Tarif",
    )
    started_on = models.DateField(verbose_name="Boshlangan sana")
    ended_on = models.DateField(null=True, blank=True, verbose_name="Tugagan sana")

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Bola tarifi"
        verbose_name_plural = "Bola tariflari"
        ordering = ["-started_on"]

    def __str__(self):
        return f"{self.student.full_name} — {self.tariff.name}"


class StudentService(models.Model):
    """Bolaga biriktirilgan qo'shimcha xizmat."""

    student = models.ForeignKey(
        "students.Student", on_delete=models.CASCADE, related_name="extra_services",
        verbose_name="Bola",
    )
    service = models.ForeignKey(
        ExtraService, on_delete=models.PROTECT, related_name="assignments",
        verbose_name="Xizmat",
    )
    started_on = models.DateField(verbose_name="Boshlangan sana")
    ended_on = models.DateField(null=True, blank=True, verbose_name="Tugagan sana")

    class Meta:
        verbose_name = "Bola xizmati"
        verbose_name_plural = "Bola xizmatlari"
        ordering = ["-started_on"]

    def __str__(self):
        return f"{self.student.full_name} — {self.service.name}"


class InvoiceStatus(models.TextChoices):
    DRAFT = "DRAFT", "Qoralama"
    ISSUED = "ISSUED", "Yaratildi"
    SENT = "SENT", "Yuborildi"
    PARTIALLY_PAID = "PARTIALLY_PAID", "Qisman to'landi"
    PAID = "PAID", "To'landi"
    OVERDUE = "OVERDUE", "Muddati o'tdi"
    CANCELED = "CANCELED", "Bekor qilindi"
    REFUNDED = "REFUNDED", "Qaytarildi"


#: To'lov qabul qilinadigan statuslar
OPEN_STATUSES = (
    InvoiceStatus.ISSUED,
    InvoiceStatus.SENT,
    InvoiceStatus.PARTIALLY_PAID,
    InvoiceStatus.OVERDUE,
)

#: Yopilgan — o'zgartirilmaydi
CLOSED_STATUSES = (InvoiceStatus.PAID, InvoiceStatus.CANCELED, InvoiceStatus.REFUNDED)


class Invoice(models.Model):
    """§14.2 Hisob-faktura — bir bola, bir oy."""

    number = models.CharField(max_length=40, unique=True, db_index=True, verbose_name="Raqam")
    student = models.ForeignKey(
        "students.Student", on_delete=models.PROTECT, related_name="invoices",
        verbose_name="Bola",
    )
    branch = models.ForeignKey(
        "branches.Branch", on_delete=models.PROTECT, related_name="invoices",
        verbose_name="Filial",
    )

    period_year = models.PositiveIntegerField(db_index=True, verbose_name="Yil")
    period_month = models.PositiveSmallIntegerField(db_index=True, verbose_name="Oy")

    issue_date = models.DateField(verbose_name="Yaratilgan sana")
    due_date = models.DateField(db_index=True, verbose_name="To'lov muddati")

    status = models.CharField(
        max_length=20, choices=InvoiceStatus.choices, default=InvoiceStatus.DRAFT,
        db_index=True, verbose_name="Holat",
    )

    subtotal = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0"))
    discount_total = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0"))
    penalty_total = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0"))
    total = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0"))
    paid_amount = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0"))

    note = models.TextField(blank=True, verbose_name="Izoh")
    cancel_reason = models.TextField(blank=True, verbose_name="Bekor qilish sababi")

    sent_at = models.DateTimeField(null=True, blank=True)
    paid_at = models.DateTimeField(null=True, blank=True)

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name="+",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Hisob-faktura"
        verbose_name_plural = "Hisob-fakturalar"
        ordering = ["-period_year", "-period_month", "-id"]
        indexes = [models.Index(fields=["student", "period_year", "period_month"])]

    def __str__(self):
        return f"{self.number} — {self.student.full_name}"

    @property
    def balance(self) -> Decimal:
        """Qolgan qarz (manfiy bo'lmaydi)."""
        return max(Decimal("0"), self.total - self.paid_amount)

    @property
    def overpayment(self) -> Decimal:
        return max(Decimal("0"), self.paid_amount - self.total)

    @property
    def is_overdue(self) -> bool:
        from django.utils import timezone

        return self.status in OPEN_STATUSES and self.due_date < timezone.localdate() and self.balance > 0

    def recalculate_totals(self, save: bool = True):
        """
        Satrlardan jami summalarni qayta hisoblaydi.

        `self.lines.all()` ishlatilmaydi: view'dagi prefetch_related keshi
        yangi qo'shilgan satrni ko'rsatmaydi va summa xato chiqadi.
        """
        subtotal = Decimal("0")
        discount = Decimal("0")
        penalty = Decimal("0")

        for line in InvoiceLine.objects.filter(invoice_id=self.pk):
            if line.kind == LineKind.DISCOUNT:
                discount += abs(line.amount)
            elif line.kind == LineKind.PENALTY:
                penalty += line.amount
            elif line.kind == LineKind.RECALCULATION:
                # Qayta hisoblash manfiy bo'lishi mumkin (ta'til/kasallik)
                subtotal += line.amount
            else:
                subtotal += line.amount

        self.subtotal = subtotal
        self.discount_total = discount
        self.penalty_total = penalty
        self.total = max(Decimal("0"), subtotal - discount + penalty)

        if save:
            self.save(update_fields=["subtotal", "discount_total", "penalty_total", "total", "updated_at"])


class LineKind(models.TextChoices):
    TARIFF = "TARIFF", "Tarif"
    SERVICE = "SERVICE", "Qo'shimcha xizmat"
    DISCOUNT = "DISCOUNT", "Chegirma"
    PENALTY = "PENALTY", "Kechikish jarimasi"
    RECALCULATION = "RECALCULATION", "Qayta hisoblash"


class InvoiceLine(models.Model):
    """§14.2 Hisob-faktura satri."""

    invoice = models.ForeignKey(
        Invoice, on_delete=models.CASCADE, related_name="lines", verbose_name="Hisob-faktura",
    )
    kind = models.CharField(max_length=20, choices=LineKind.choices, verbose_name="Turi")
    description = models.CharField(max_length=200, verbose_name="Tavsif")
    quantity = models.DecimalField(max_digits=8, decimal_places=2, default=Decimal("1"))
    unit_price = models.DecimalField(max_digits=14, decimal_places=2, default=Decimal("0"))
    amount = models.DecimalField(max_digits=14, decimal_places=2, verbose_name="Summa")

    class Meta:
        verbose_name = "Hisob-faktura satri"
        verbose_name_plural = "Hisob-faktura satrlari"
        ordering = ["id"]

    def __str__(self):
        return f"{self.description}: {self.amount:,.0f}"
