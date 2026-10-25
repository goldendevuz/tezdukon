"""Oylik maosh (Salary/Payroll) modeli."""

from django.db import models


class SalaryStatus(models.TextChoices):
    DRAFT = "DRAFT", "Qoralama"
    CALCULATED = "CALCULATED", "Hisoblangan"
    APPROVED = "APPROVED", "Tasdiqlangan"
    PAID = "PAID", "To'langan"
    CANCELED = "CANCELED", "Bekor qilingan"


class Salary(models.Model):
    employee = models.ForeignKey(
        "employees.Employee",
        on_delete=models.PROTECT,
        related_name="salaries",
        db_index=True,
    )
    branch = models.ForeignKey(
        "branches.Branch",
        on_delete=models.PROTECT,
        related_name="salaries",
        db_index=True,
    )

    period_month = models.PositiveIntegerField(db_index=True)  # 1-12
    period_year = models.PositiveIntegerField(db_index=True)   # 2024

    # Tarkibiy qismlar
    base_amount = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    lesson_bonus = models.DecimalField(
        max_digits=14, decimal_places=2, default=0, help_text="Darslar uchun qo'shimcha"
    )
    kpi_bonus = models.DecimalField(
        max_digits=14, decimal_places=2, default=0, help_text="KPI bonusi"
    )
    other_bonus = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    penalty = models.DecimalField(max_digits=14, decimal_places=2, default=0, help_text="Jarima")
    # §14.6 Ushlanma va soliq
    advance_deduction = models.DecimalField(
        max_digits=14, decimal_places=2, default=0, help_text="Ushlab qolingan avans",
    )
    tax_amount = models.DecimalField(
        max_digits=14, decimal_places=2, default=0, help_text="Ushlab qolingan soliq",
    )
    final_amount = models.DecimalField(max_digits=14, decimal_places=2, default=0)

    # Hisoblash tafsilotlari (JSON sifatida saqlash uchun)
    calculation_details = models.JSONField(default=dict, blank=True)

    status = models.CharField(
        max_length=20, choices=SalaryStatus.choices, default=SalaryStatus.DRAFT, db_index=True
    )

    calculated_by = models.ForeignKey(
        "users.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="calculated_salaries"
    )
    calculated_at = models.DateTimeField(null=True, blank=True)
    approved_by = models.ForeignKey(
        "users.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="approved_salaries"
    )
    approved_at = models.DateTimeField(null=True, blank=True)
    paid_by = models.ForeignKey(
        "users.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="paid_salaries"
    )
    paid_at = models.DateTimeField(null=True, blank=True)

    comment = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Oylik maosh"
        verbose_name_plural = "Oylik maoshlar"
        unique_together = [("employee", "period_month", "period_year")]
        ordering = ["-period_year", "-period_month"]
        indexes = [
            models.Index(fields=["employee", "period_year", "period_month"]),
            models.Index(fields=["branch", "period_year", "period_month"]),
            models.Index(fields=["status"]),
        ]

    def __str__(self):
        return f"{self.employee} — {self.period_month}/{self.period_year} — {self.final_amount}"


class StaffAttendanceStatus(models.TextChoices):
    PRESENT = "PRESENT", "Keldi"
    ABSENT = "ABSENT", "Kelmadi"
    LEAVE = "LEAVE", "Ta'til / ruxsat"
    SICK = "SICK", "Kasal"
    REMOTE = "REMOTE", "Masofadan"
    HOLIDAY = "HOLIDAY", "Dam olish kuni"


#: Ishlagan deb hisoblanadigan statuslar (ish haqi uchun)
WORKED_STATUSES = (StaffAttendanceStatus.PRESENT, StaffAttendanceStatus.REMOTE)


class StaffAttendance(models.Model):
    """§14.6 Xodim davomati — ishlangan kun/soat ish haqi hisobiga asos."""

    employee = models.ForeignKey(
        "employees.Employee", on_delete=models.CASCADE, related_name="attendances",
        verbose_name="Xodim",
    )
    branch = models.ForeignKey(
        "branches.Branch", on_delete=models.SET_NULL, null=True, blank=True,
        related_name="staff_attendances",
    )
    work_date = models.DateField(db_index=True, verbose_name="Sana")
    status = models.CharField(
        max_length=20, choices=StaffAttendanceStatus.choices,
        default=StaffAttendanceStatus.PRESENT, verbose_name="Holat",
    )
    check_in = models.TimeField(null=True, blank=True, verbose_name="Kelgan vaqt")
    check_out = models.TimeField(null=True, blank=True, verbose_name="Ketgan vaqt")
    hours_worked = models.DecimalField(
        max_digits=5, decimal_places=2, default=0, verbose_name="Ishlangan soat",
    )
    note = models.CharField(max_length=200, blank=True)

    marked_by = models.ForeignKey(
        "users.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="+",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Xodim davomati"
        verbose_name_plural = "Xodim davomatlari"
        ordering = ["-work_date"]
        constraints = [
            models.UniqueConstraint(
                fields=["employee", "work_date"], name="uniq_staff_attendance_day",
            )
        ]

    def __str__(self):
        return f"{self.employee} — {self.work_date} — {self.get_status_display()}"

    @property
    def is_worked(self) -> bool:
        return self.status in WORKED_STATUSES


class AdvanceStatus(models.TextChoices):
    PENDING = "PENDING", "Kutilmoqda"
    DEDUCTED = "DEDUCTED", "Ushlab qolindi"
    CANCELED = "CANCELED", "Bekor qilindi"


class SalaryAdvance(models.Model):
    """§14.6 Avans — oy o'rtasida berilgan pul, maoshdan ushlab qolinadi."""

    employee = models.ForeignKey(
        "employees.Employee", on_delete=models.PROTECT, related_name="advances",
        verbose_name="Xodim",
    )
    amount = models.DecimalField(max_digits=14, decimal_places=2, verbose_name="Summa")
    period_month = models.PositiveIntegerField(db_index=True)
    period_year = models.PositiveIntegerField(db_index=True)
    given_date = models.DateField(verbose_name="Berilgan sana")
    reason = models.CharField(max_length=200, blank=True)

    status = models.CharField(
        max_length=20, choices=AdvanceStatus.choices, default=AdvanceStatus.PENDING,
        db_index=True,
    )
    #: Qaysi maoshdan ushlandi
    deducted_from = models.ForeignKey(
        "payroll.Salary", on_delete=models.SET_NULL, null=True, blank=True, related_name="advances",
    )

    given_by = models.ForeignKey(
        "users.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="+",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Avans"
        verbose_name_plural = "Avanslar"
        ordering = ["-given_date"]

    def __str__(self):
        return f"{self.employee} — {self.amount} ({self.period_month}/{self.period_year})"


class ComponentKind(models.TextChoices):
    """§14.6 (B/C) Maosh sxemasi komponent turlari."""
    FIXED = "FIXED", "Belgilangan summa"
    PER_CHILD = "PER_CHILD", "Bola soni uchun"
    PER_LESSON = "PER_LESSON", "Dars uchun"
    HOURLY = "HOURLY", "Soatlik"
    PERCENTAGE = "PERCENTAGE", "Guruh tushumidan foiz"
    KPI = "KPI", "KPI bonusi"


class SalaryScheme(models.Model):
    """
    §14.6 (C) Qayta ishlatiladigan maosh sxemasi — nomlangan komponentlar to'plami.
    Bir sxema ko'p xodimga biriktiriladi (C). Sxema ichida istalgan komponentlar
    birga yig'iladi (B) — masalan: belgilangan baza + bola soni + KPI.
    """
    organization = models.ForeignKey(
        "organizations.Organization", on_delete=models.CASCADE, null=True, blank=True,
        related_name="salary_schemes",
    )
    name = models.CharField(max_length=120, verbose_name="Sxema nomi")
    description = models.CharField(max_length=200, blank=True)
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Maosh sxemasi"
        verbose_name_plural = "Maosh sxemalari"
        ordering = ["name"]

    def __str__(self):
        return self.name


class SchemeComponent(models.Model):
    """Sxemadagi bitta komponent — turi + stavka."""
    scheme = models.ForeignKey(
        SalaryScheme, on_delete=models.CASCADE, related_name="components")
    kind = models.CharField(max_length=20, choices=ComponentKind.choices)
    # FIXED/KPI: to'g'ridan summa (KPI uchun e'tiborsiz — KPIRecord'dan olinadi).
    # PER_CHILD/PER_LESSON/HOURLY: birlik stavkasi. PERCENTAGE: foiz (0-100).
    rate = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    label = models.CharField(max_length=100, blank=True)

    class Meta:
        verbose_name = "Sxema komponenti"
        verbose_name_plural = "Sxema komponentlari"
        ordering = ["id"]
        constraints = [
            models.UniqueConstraint(fields=["scheme", "kind"], name="uniq_scheme_kind"),
        ]

    def __str__(self):
        return f"{self.scheme.name}: {self.get_kind_display()}"
