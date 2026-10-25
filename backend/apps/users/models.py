"""
User model — barcha rollar shu modeldan boshqariladi.
Role-based permission tizimi shu yerda quriladi.
"""

from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.db import models
from django.utils import timezone


class UserRole(models.TextChoices):
    OWNER = "OWNER", "Egasi"
    SUPER_ADMIN = "SUPER_ADMIN", "Super Admin"
    BRANCH_ADMIN = "BRANCH_ADMIN", "Filial Admini"
    ADMIN = "ADMIN", "Admin"
    ACCOUNTANT = "ACCOUNTANT", "Buxgalter"
    TEACHER = "TEACHER", "Tarbiyachi"
    ASSISTANT_TEACHER = "ASSISTANT_TEACHER", "Yordamchi tarbiyachi"
    RECEPTIONIST = "RECEPTIONIST", "Resepsionist"
    HR_MANAGER = "HR_MANAGER", "HR Menejer"
    NURSE = "NURSE", "Hamshira"
    COOK = "COOK", "Oshxona xodimi"
    PARENT = "PARENT", "Ota-ona"
    STUDENT = "STUDENT", "Bola"
    STAFF = "STAFF", "Xodim"
    AUDITOR = "AUDITOR", "Auditor"


class UserManager(BaseUserManager):
    def create_user(self, phone, password=None, **extra_fields):
        if not phone:
            raise ValueError("Telefon raqam majburiy")
        user = self.model(phone=phone, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, phone, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("role", UserRole.OWNER)
        return self.create_user(phone, password, **extra_fields)


class User(AbstractBaseUser, PermissionsMixin):
    phone = models.CharField(max_length=20, unique=True, db_index=True)
    email = models.EmailField(blank=True)
    first_name = models.CharField(max_length=100)
    last_name = models.CharField(max_length=100)
    middle_name = models.CharField(max_length=100, blank=True)
    role = models.CharField(max_length=30, choices=UserRole.choices, default=UserRole.STAFF)

    # Filial bog'liq rollar uchun — None bo'lsa barcha filial
    branch = models.ForeignKey(
        "branches.Branch",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="staff_users",
    )
    # §2.2 Foydalanuvchi bitta tashkilotga tegishli (tenant izolyatsiyasi)
    organization = models.ForeignKey(
        "organizations.Organization",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="users",
        db_index=True,
    )

    avatar = models.ImageField(upload_to="avatars/", null=True, blank=True)
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    date_joined = models.DateTimeField(default=timezone.now)
    last_login = models.DateTimeField(null=True, blank=True)

    objects = UserManager()

    USERNAME_FIELD = "phone"
    REQUIRED_FIELDS = ["first_name", "last_name"]

    class Meta:
        verbose_name = "Foydalanuvchi"
        verbose_name_plural = "Foydalanuvchilar"
        indexes = [
            models.Index(fields=["phone"]),
            models.Index(fields=["role"]),
            models.Index(fields=["branch", "role"]),
        ]

    def save(self, *args, **kwargs):
        # Telefon raqamni tozalaymiz — bo'shliq/chiziqcha/qavslarni olib tashlaymiz
        if self.phone:
            import re
            self.phone = re.sub(r"[\s\-()]", "", self.phone).strip()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.full_name} ({self.get_role_display()})"

    @property
    def full_name(self):
        return f"{self.last_name} {self.first_name}".strip()

    @property
    def is_owner(self):
        return self.role == UserRole.OWNER

    @property
    def is_super_admin(self):
        return self.role == UserRole.SUPER_ADMIN

    @property
    def is_branch_admin(self):
        return self.role == UserRole.BRANCH_ADMIN

    @property
    def is_teacher(self):
        return self.role in (UserRole.TEACHER, UserRole.ASSISTANT_TEACHER)

    @property
    def is_parent_user(self):
        return self.role == UserRole.PARENT

    @property
    def is_accountant(self):
        return self.role == UserRole.ACCOUNTANT

    @property
    def has_finance_access(self):
        return self.role in (
            UserRole.OWNER,
            UserRole.SUPER_ADMIN,
            UserRole.BRANCH_ADMIN,
            UserRole.ACCOUNTANT,
        )

    @property
    def has_full_access(self):
        return self.role in (UserRole.OWNER, UserRole.SUPER_ADMIN)
