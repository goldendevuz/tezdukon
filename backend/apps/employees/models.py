"""Xodim (Employee) modeli."""

from django.db import models


class EmployeeStatus(models.TextChoices):
    ACTIVE = "ACTIVE", "Faol"
    ON_VACATION = "ON_VACATION", "Ta'tilda"
    SUSPENDED = "SUSPENDED", "To'xtatilgan"
    FIRED = "FIRED", "Ishdan bo'shatilgan"
    ARCHIVED = "ARCHIVED", "Arxivlangan"


class SalaryType(models.TextChoices):
    FIXED = "FIXED", "Belgilangan"
    PER_CHILD = "PER_CHILD", "Bola soni uchun"
    HOURLY = "HOURLY", "Soatlik"
    PER_LESSON = "PER_LESSON", "Dars uchun"
    PERCENTAGE = "PERCENTAGE", "Foiz"
    KPI_BASED = "KPI_BASED", "KPI asosida"
    MIXED = "MIXED", "Aralash"


class Employee(models.Model):
    user = models.OneToOneField(
        "users.User",
        on_delete=models.CASCADE,
        related_name="employee_profile",
    )
    branch = models.ForeignKey(
        "branches.Branch",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="employees",
        db_index=True,
    )
    position = models.CharField(max_length=100, help_text="Lavozim nomi")
    hire_date = models.DateField()
    fire_date = models.DateField(null=True, blank=True)
    status = models.CharField(
        max_length=20, choices=EmployeeStatus.choices, default=EmployeeStatus.ACTIVE, db_index=True
    )

    # Maosh sozlamalari
    salary_type = models.CharField(max_length=20, choices=SalaryType.choices, default=SalaryType.FIXED)
    base_salary = models.DecimalField(max_digits=14, decimal_places=2, default=0)

    # Teacher uchun: dars uchun to'lov yoki foiz
    per_lesson_rate = models.DecimalField(
        max_digits=14, decimal_places=2, default=0, help_text="Har bir dars uchun to'lov"
    )
    revenue_percent = models.DecimalField(
        max_digits=5, decimal_places=2, default=0, help_text="Guruh tushumidan foiz (0-100)"
    )
    # §14.6 Soatbay stavka va soliq
    hourly_rate = models.DecimalField(
        max_digits=14, decimal_places=2, default=0, help_text="Bir soat uchun to'lov (HOURLY)"
    )
    # Bola soni asosidagi maosh: guruhdagi har bir qatnashuvchi bola uchun stavka
    per_child_rate = models.DecimalField(
        max_digits=14, decimal_places=2, default=0, help_text="Har bir bola uchun to'lov (PER_CHILD)"
    )
    # KPI bonusi maoshga qo'shiladimi (ixtiyoriy — 'Fixed' va 'Fixed+KPI' ni ajratadi)
    kpi_enabled = models.BooleanField(
        default=False, help_text="KPI bonusi maoshga qo'shiladimi"
    )
    # §14.6 (B/C) Maosh sxemasi — o'rnatilsa, salary_type o'rniga sxema komponentlari yig'iladi
    salary_scheme = models.ForeignKey(
        "payroll.SalaryScheme", on_delete=models.SET_NULL, null=True, blank=True,
        related_name="employees", help_text="O'rnatilsa maosh shu sxema bo'yicha hisoblanadi",
    )
    tax_percent = models.DecimalField(
        max_digits=5, decimal_places=2, default=0, help_text="Ushlab qolinadigan soliq foizi (0-100)"
    )

    passport_number = models.CharField(max_length=20, blank=True)
    emergency_contact = models.CharField(max_length=20, blank=True)
    notes = models.TextField(blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Xodim"
        verbose_name_plural = "Xodimlar"
        indexes = [
            models.Index(fields=["branch", "status"]),
            models.Index(fields=["status"]),
        ]

    def __str__(self):
        return f"{self.user.full_name} — {self.position}"
