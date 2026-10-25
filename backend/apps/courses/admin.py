from django.contrib import admin
from django.utils.html import format_html

from apps.courses.models import Course


@admin.register(Course)
class CourseAdmin(admin.ModelAdmin):
    list_display = ["name", "default_monthly_fee_display", "duration_months", "active_badge", "created_at"]
    list_filter = ["is_active"]
    search_fields = ["name", "description"]
    ordering = ["name"]
    readonly_fields = ["created_at"]

    fieldsets = (
        ("Asosiy", {"fields": ("name", "is_active", "description")}),
        ("Moliya va muddat", {"fields": ("default_monthly_fee", "duration_months")}),
        ("Vaqt", {"fields": ("created_at",), "classes": ("collapse",)}),
    )

    def default_monthly_fee_display(self, obj):
        return format_html("<b>{} so'm</b>", f"{obj.default_monthly_fee:,.0f}")
    default_monthly_fee_display.short_description = "Oylik to'lov"

    def active_badge(self, obj):
        if obj.is_active:
            return format_html('<span style="background:#16a34a;color:white;padding:2px 8px;border-radius:4px;">Faol</span>')
        return format_html('<span style="background:#dc2626;color:white;padding:2px 8px;border-radius:4px;">Nofaol</span>')
    active_badge.short_description = "Holat"
