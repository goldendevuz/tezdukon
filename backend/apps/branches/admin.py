from django.contrib import admin
from django.utils.html import format_html

from apps.branches.models import Branch, BranchStatus


@admin.register(Branch)
class BranchAdmin(admin.ModelAdmin):
    list_display = ["name", "status_badge", "manager", "phone", "working_hours", "capacity", "created_at"]
    list_filter = ["status"]
    search_fields = ["name", "phone", "address"]
    ordering = ["name"]
    readonly_fields = ["created_at", "updated_at"]

    fieldsets = (
        ("Asosiy", {"fields": ("name", "status", "manager")}),
        ("Aloqa", {"fields": ("phone", "address", "working_hours")}),
        ("Moliya", {"fields": ("rent_amount", "capacity")}),
        ("Boshqa", {"fields": ("timezone", "opening_date", "description")}),
        ("Vaqt", {"fields": ("created_at", "updated_at"), "classes": ("collapse",)}),
    )

    def status_badge(self, obj):
        colors = {
            BranchStatus.ACTIVE: "#16a34a",
            BranchStatus.INACTIVE: "#d97706",
            BranchStatus.CLOSED: "#dc2626",
        }
        color = colors.get(obj.status, "#6b7280")
        return format_html(
            '<span style="background:{}; color:white; padding:2px 8px; border-radius:4px;">{}</span>',
            color, obj.get_status_display(),
        )
    status_badge.short_description = "Holat"
