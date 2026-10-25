"""
§18.2 Sog'liq profili va §18.3 Dori berish workflow.

Maxfiylik (§18): tibbiy ma'lumot faqat maxsus ruxsatli xodimlar (hamshira,
admin, egasi) va bolaning o'z ota-onasiga ko'rinadi. Tarbiyachi ko'rmaydi.
"""

from django.conf import settings
from django.db import models


class BloodGroup(models.TextChoices):
    A_POS = "A+", "A (II) Rh+"
    A_NEG = "A-", "A (II) Rh−"
    B_POS = "B+", "B (III) Rh+"
    B_NEG = "B-", "B (III) Rh−"
    AB_POS = "AB+", "AB (IV) Rh+"
    AB_NEG = "AB-", "AB (IV) Rh−"
    O_POS = "O+", "O (I) Rh+"
    O_NEG = "O-", "O (I) Rh−"


class HealthProfile(models.Model):
    """Bolaning tibbiy pasporti — har bir bolada bittadan."""

    student = models.OneToOneField(
        "students.Student", on_delete=models.CASCADE, related_name="health_profile",
        verbose_name="Bola",
    )

    blood_group = models.CharField(
        max_length=3, choices=BloodGroup.choices, blank=True, verbose_name="Qon guruhi",
    )
    allergies = models.TextField(blank=True, verbose_name="Allergiyalar")
    chronic_conditions = models.TextField(blank=True, verbose_name="Surunkali kasalliklar")
    doctor_recommendation = models.TextField(blank=True, verbose_name="Shifokor tavsiyasi")
    allowed_medications = models.TextField(blank=True, verbose_name="Ruxsat etilgan dorilar")
    forbidden_medications = models.TextField(blank=True, verbose_name="Taqiqlangan dorilar")

    # Tibbiy ma'lumotnoma (fayl saqlash keyingi bosqichda — hozircha holat va muddat)
    has_medical_certificate = models.BooleanField(
        default=False, verbose_name="Tibbiy ma'lumotnoma mavjud",
    )
    certificate_valid_until = models.DateField(
        null=True, blank=True, verbose_name="Ma'lumotnoma amal qilish muddati",
    )

    emergency_contact_name = models.CharField(
        max_length=150, blank=True, verbose_name="Favqulodda kontakt (F.I.Sh.)",
    )
    emergency_contact_phone = models.CharField(
        max_length=20, blank=True, verbose_name="Favqulodda kontakt (telefon)",
    )
    emergency_contact_relation = models.CharField(
        max_length=50, blank=True, verbose_name="Qarindoshlik darajasi",
    )

    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name="+",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Sog'liq profili"
        verbose_name_plural = "Sog'liq profillari"

    def __str__(self):
        return f"{self.student.full_name} — sog'liq profili"

    @property
    def allergy_list(self) -> list[str]:
        """Allergiyalar matnini normallashtirilgan ro'yxatga aylantiradi."""
        raw = self.allergies.replace(";", ",").replace("\n", ",")
        return [a.strip().lower() for a in raw.split(",") if a.strip()]

    @property
    def certificate_is_expired(self) -> bool:
        from django.utils import timezone

        if not self.certificate_valid_until:
            return False
        return self.certificate_valid_until < timezone.localdate()


class Vaccination(models.Model):
    """Emlash yozuvi."""

    student = models.ForeignKey(
        "students.Student", on_delete=models.CASCADE, related_name="vaccinations",
        verbose_name="Bola",
    )
    name = models.CharField(max_length=150, verbose_name="Emlash nomi")
    dose_number = models.PositiveSmallIntegerField(default=1, verbose_name="Doza raqami")
    given_date = models.DateField(verbose_name="Berilgan sana")
    next_due_date = models.DateField(null=True, blank=True, verbose_name="Keyingi muddat")
    note = models.TextField(blank=True, verbose_name="Izoh")

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name="+",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Emlash"
        verbose_name_plural = "Emlashlar"
        ordering = ["-given_date"]
        constraints = [
            models.UniqueConstraint(
                fields=["student", "name", "dose_number"],
                name="uniq_vaccination_student_name_dose",
            )
        ]

    def __str__(self):
        return f"{self.student.full_name} — {self.name} ({self.dose_number}-doza)"


class MedicationStatus(models.TextChoices):
    PENDING = "PENDING", "Tasdiq kutilmoqda"
    ACTIVE = "ACTIVE", "Amalda"
    COMPLETED = "COMPLETED", "Yakunlangan"
    CANCELED = "CANCELED", "Bekor qilingan"


class MedicationOrder(models.Model):
    """
    §18.3 Dori berish tayinlovi.

    Oqim: yozuv yaratiladi (PENDING) → ota-ona roziligi + shifokor hujjati
    biriktiriladi → tasdiqlanadi (ACTIVE) → xodim har berishda tasdiqlaydi →
    muddat tugagach yoki qo'lda YAKUNLANADI.
    """

    student = models.ForeignKey(
        "students.Student", on_delete=models.PROTECT, related_name="medication_orders",
        verbose_name="Bola",
    )
    medication_name = models.CharField(max_length=200, verbose_name="Dori nomi")
    dosage = models.CharField(max_length=100, verbose_name="Doza")
    schedule_note = models.CharField(
        max_length=200, blank=True, verbose_name="Berish vaqti / jadval",
    )
    start_date = models.DateField(verbose_name="Boshlanish sanasi")
    end_date = models.DateField(verbose_name="Tugash sanasi")

    responsible = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="medication_orders",
        verbose_name="Mas'ul xodim",
    )

    parent_consent = models.BooleanField(default=False, verbose_name="Ota-ona roziligi")
    doctor_document_note = models.TextField(blank=True, verbose_name="Shifokor hujjati")

    status = models.CharField(
        max_length=20, choices=MedicationStatus.choices,
        default=MedicationStatus.PENDING, db_index=True, verbose_name="Holat",
    )
    cancel_reason = models.TextField(blank=True, verbose_name="Bekor qilish sababi")

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name="+",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Dori tayinlovi"
        verbose_name_plural = "Dori tayinlovlari"
        ordering = ["-start_date", "-id"]

    def __str__(self):
        return f"{self.student.full_name} — {self.medication_name}"

    @property
    def is_active_today(self) -> bool:
        from django.utils import timezone

        today = timezone.localdate()
        return (
            self.status == MedicationStatus.ACTIVE
            and self.start_date <= today <= self.end_date
        )


class MedicationAdministration(models.Model):
    """Dori berilgan fakt — har bir berish alohida yozuv (o'chirilmaydi)."""

    order = models.ForeignKey(
        MedicationOrder, on_delete=models.PROTECT, related_name="administrations",
        verbose_name="Tayinlov",
    )
    given_at = models.DateTimeField(verbose_name="Berilgan vaqt")
    dose_given = models.CharField(max_length=100, verbose_name="Berilgan doza")
    given_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="+",
        verbose_name="Bergan xodim",
    )
    note = models.TextField(blank=True, verbose_name="Izoh")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Dori berish yozuvi"
        verbose_name_plural = "Dori berish yozuvlari"
        ordering = ["-given_at"]

    def __str__(self):
        return f"{self.order.medication_name} — {self.given_at:%d.%m.%Y %H:%M}"
