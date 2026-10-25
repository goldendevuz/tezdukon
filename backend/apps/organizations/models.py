"""
§2.2 Ko'p tenantlik — Tashkilot (bog'cha tarmog'i) = tenant.

Iyerarxiya: Tashkilot → Filial → Guruh → Bola. Har bir domen obyekti o'z
filiali orqali tashkilotga tegishli; foydalanuvchi ham bitta tashkilotga
biriktiriladi. Ma'lumot izolyatsiyasi tashkilot darajasida ta'minlanadi.
"""

from django.db import models


class PlanTier(models.TextChoices):
    FREE = "FREE", "Bepul"
    STARTER = "STARTER", "Boshlang'ich"
    PRO = "PRO", "Professional"
    ENTERPRISE = "ENTERPRISE", "Korporativ"


class Organization(models.Model):
    name = models.CharField(max_length=200, verbose_name="Tashkilot nomi")
    slug = models.SlugField(max_length=100, unique=True, db_index=True)

    plan = models.CharField(
        max_length=20, choices=PlanTier.choices, default=PlanTier.STARTER,
        verbose_name="Tarif reja",
    )
    is_active = models.BooleanField(default=True, db_index=True)

    # Kontakt / egasi
    owner_phone = models.CharField(max_length=20, blank=True)
    contact_email = models.EmailField(blank=True)

    # §14.1 tarif bo'yicha limitlar (§19.2 fayl limitlari shu yerdan)
    max_branches = models.PositiveIntegerField(default=1)
    max_students = models.PositiveIntegerField(default=100)
    max_file_mb = models.PositiveIntegerField(default=20)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Tashkilot"
        verbose_name_plural = "Tashkilotlar"
        ordering = ["name"]

    def __str__(self):
        return self.name
