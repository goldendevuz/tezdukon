"""
§18.1 Ovqatlanish — taomlar, kunlik menyu va porsiyalar.

Menyu filial + sana + ovqat turi kesimida tuziladi. E'lon qilingach ota-onalar
ko'radi. Taom tarkibidagi allergenlar bola sog'liq profilidagi allergiyalar
bilan solishtirilib, ogohlantirish beriladi (§18.2 bilan bog'lanish).
"""

from django.conf import settings
from django.db import models


class MealType(models.TextChoices):
    BREAKFAST = "BREAKFAST", "Nonushta"
    SECOND_BREAKFAST = "SECOND_BREAKFAST", "Ikkinchi nonushta"
    LUNCH = "LUNCH", "Tushlik"
    SNACK = "SNACK", "Kechki salqin"


class Dish(models.Model):
    """Taom kartotekasi — menyularda qayta ishlatiladi."""

    name = models.CharField(max_length=150, unique=True, verbose_name="Taom nomi")
    description = models.TextField(blank=True, verbose_name="Tavsif")
    ingredients = models.TextField(blank=True, verbose_name="Tarkibi")

    #: Vergul bilan ajratilgan allergenlar — sog'liq profili bilan solishtiriladi
    allergens = models.CharField(
        max_length=300, blank=True,
        verbose_name="Allergenlar",
        help_text="Vergul bilan ajrating: yong'oq, sut, tuxum",
    )

    calories = models.PositiveIntegerField(
        null=True, blank=True, verbose_name="Kaloriya (1 porsiya)",
    )
    is_active = models.BooleanField(default=True, verbose_name="Faol")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Taom"
        verbose_name_plural = "Taomlar"
        ordering = ["name"]

    def __str__(self):
        return self.name

    @property
    def allergen_list(self) -> list[str]:
        raw = self.allergens.replace(";", ",").replace("\n", ",")
        return [a.strip().lower() for a in raw.split(",") if a.strip()]


class MenuStatus(models.TextChoices):
    DRAFT = "DRAFT", "Qoralama"
    PUBLISHED = "PUBLISHED", "E'lon qilingan"


class DailyMenu(models.Model):
    """Filialning bir kunlik menyusi."""

    branch = models.ForeignKey(
        "branches.Branch", on_delete=models.CASCADE, related_name="daily_menus",
        verbose_name="Filial",
    )
    menu_date = models.DateField(db_index=True, verbose_name="Sana")
    note = models.TextField(blank=True, verbose_name="Izoh")

    status = models.CharField(
        max_length=20, choices=MenuStatus.choices, default=MenuStatus.DRAFT,
        db_index=True, verbose_name="Holat",
    )
    published_at = models.DateTimeField(null=True, blank=True)

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name="+",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Kunlik menyu"
        verbose_name_plural = "Kunlik menyular"
        ordering = ["-menu_date"]
        constraints = [
            models.UniqueConstraint(
                fields=["branch", "menu_date"], name="uniq_menu_branch_date",
            )
        ]

    def __str__(self):
        return f"{self.branch.name} — {self.menu_date}"

    @property
    def total_calories(self) -> int:
        return sum(i.dish.calories or 0 for i in self.items.all())


class MenuItem(models.Model):
    """Menyudagi bitta taom satri."""

    menu = models.ForeignKey(
        DailyMenu, on_delete=models.CASCADE, related_name="items", verbose_name="Menyu",
    )
    meal_type = models.CharField(
        max_length=20, choices=MealType.choices, verbose_name="Ovqat turi",
    )
    dish = models.ForeignKey(
        Dish, on_delete=models.PROTECT, related_name="menu_items", verbose_name="Taom",
    )
    portion_count = models.PositiveIntegerField(default=0, verbose_name="Porsiya soni")
    serve_time = models.TimeField(null=True, blank=True, verbose_name="Berish vaqti")

    class Meta:
        verbose_name = "Menyu satri"
        verbose_name_plural = "Menyu satrlari"
        ordering = ["meal_type", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["menu", "meal_type", "dish"], name="uniq_menuitem_menu_meal_dish",
            )
        ]

    def __str__(self):
        return f"{self.get_meal_type_display()}: {self.dish.name}"
