from django.contrib import admin
from django.utils.html import format_html

from apps.expenses.models import Expense, ExpenseStatus


@admin.register(Expense)
class ExpenseAdmin(admin.ModelAdmin):
    list_display = ["branch", "category_display", "amount_display", "date", "status_badge", "vendor", "created_by"]
    list_filter = ["status", "category", "branch"]
    search_fields = ["description", "vendor"]
    date_hierarchy = "date"
    ordering = ["-date"]
    readonly_fields = ["created_at", "updated_at", "created_by", "approved_by", "approved_at", "paid_by", "paid_at"]

    fieldsets = (
        ("Asosiy", {"fields": ("branch", "category", "amount", "date", "description")}),
        ("Holat", {"fields": ("status", "vendor", "attachment", "salary")}),
        ("Mas'uliyat", {"fields": ("created_by", "approved_by", "approved_at", "paid_by", "paid_at")}),
        ("Vaqt", {"fields": ("created_at", "updated_at"), "classes": ("collapse",)}),
    )

    def has_delete_permission(self, request, obj=None):
        return False

    def save_model(self, request, obj, form, change):
        if not change:
            obj.created_by = request.user
        super().save_model(request, obj, form, change)

    def status_badge(self, obj):
        colors = {
            ExpenseStatus.DRAFT: "#6b7280",
            ExpenseStatus.APPROVED: "#0891b2",
            ExpenseStatus.PAID: "#16a34a",
            ExpenseStatus.CANCELED: "#dc2626",
        }
        color = colors.get(obj.status, "#6b7280")
        return format_html(
            '<span style="background:{}; color:white; padding:2px 8px; border-radius:4px;">{}</span>',
            color, obj.get_status_display(),
        )
    status_badge.short_description = "Holat"

    def amount_display(self, obj):
        return format_html("<b>{} so'm</b>", f"{obj.amount:,.0f}")
    amount_display.short_description = "Miqdor"

    def category_display(self, obj):
        return obj.get_category_display()
    category_display.short_description = "Kategoriya"
