from django.contrib import admin

from apps.meals.models import DailyMenu, Dish, MenuItem


@admin.register(Dish)
class DishAdmin(admin.ModelAdmin):
    list_display = ("name", "allergens", "calories", "is_active")
    list_filter = ("is_active",)
    search_fields = ("name", "ingredients", "allergens")


class MenuItemInline(admin.TabularInline):
    model = MenuItem
    extra = 1
    autocomplete_fields = ("dish",)


@admin.register(DailyMenu)
class DailyMenuAdmin(admin.ModelAdmin):
    list_display = ("branch", "menu_date", "status", "published_at")
    list_filter = ("branch", "status")
    date_hierarchy = "menu_date"
    inlines = [MenuItemInline]
