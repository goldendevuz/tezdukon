"""
O'quvchi (Student) modeli.
Muhim: debt field yo'q — debt avtomatik hisoblanadi service layer orqali.
"""

from django.db import models


class StudentStatus(models.TextChoices):
    ACTIVE = "ACTIVE", "Faol"
    PAUSED = "PAUSED", "To'xtatilgan"
    LEFT = "LEFT", "Ketgan"
    GRADUATED = "GRADUATED", "Bitirgan"
    TRIAL = "TRIAL", "Sinov darsida"
    ARCHIVED = "ARCHIVED", "Arxivlangan"


#: Bog'chaga kunlik qatnaydigan bolalar — davomat va kunlik jurnal uchun.
#: Sinov davridagi bola ham qatnaydi (§6.2), shuning uchun TRIAL kiritilgan.
#: Diqqat: moliyaviy va statistik hisoblar uchun faqat ACTIVE ishlatiladi.
ATTENDING_STATUSES = (StudentStatus.ACTIVE, StudentStatus.TRIAL)


class Gender(models.TextChoices):
    MALE = "M", "Erkak"
    FEMALE = "F", "Ayol"


class Student(models.Model):
    first_name = models.CharField(max_length=100)
    last_name = models.CharField(max_length=100)
    middle_name = models.CharField(max_length=100, blank=True)
    birth_date = models.DateField(null=True, blank=True)
    gender = models.CharField(max_length=1, choices=Gender.choices, blank=True)
    phone = models.CharField(max_length=20, blank=True)

    parent = models.ForeignKey(
        "parents.Parent",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="children",
        db_index=True,
    )
    group = models.ForeignKey(
        "groups.Group",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="students",
        db_index=True,
    )
    # Denormalized — tezroq query uchun
    branch = models.ForeignKey(
        "branches.Branch",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="students",
        db_index=True,
    )

    enrollment_date = models.DateField(null=True, blank=True, db_index=True)
    left_date = models.DateField(null=True, blank=True)

    status = models.CharField(
        max_length=20, choices=StudentStatus.choices, default=StudentStatus.ACTIVE, db_index=True
    )

    # Chegirma va stipendiya: expected to'lovga ta'sir qiladi
    discount_percent = models.DecimalField(
        max_digits=5, decimal_places=2, default=0, help_text="Chegirma foizi (0-100)"
    )
    scholarship_amount = models.DecimalField(
        max_digits=14, decimal_places=2, default=0, help_text="Oylik stipendiya miqdori"
    )

    # Qo'shilish manbai — qo'lda yoki ommaviy import (paste) orqali
    source = models.CharField(
        max_length=10,
        choices=[("MANUAL", "Qo'lda"), ("IMPORT", "Import")],
        default="MANUAL",
        db_index=True,
    )

    comment = models.TextField(blank=True)
    avatar = models.ImageField(upload_to="students/", null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "O'quvchi"
        verbose_name_plural = "O'quvchilar"
        ordering = ["last_name", "first_name"]
        indexes = [
            models.Index(fields=["group", "status"]),
            models.Index(fields=["parent"]),
            models.Index(fields=["branch", "status"]),
            models.Index(fields=["status"]),
            models.Index(fields=["enrollment_date"]),
        ]

    def __str__(self):
        return f"{self.last_name} {self.first_name}"

    @property
    def full_name(self):
        return f"{self.last_name} {self.first_name}".strip()

    @property
    def is_active(self):
        return self.status == StudentStatus.ACTIVE
