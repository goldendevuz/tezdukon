"""Payment Django Admin — production-ready, vizual va convenient."""

from django.contrib import admin
from django.utils.html import format_html

from apps.payments.models import Payment, PaymentStatus


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = [
        "receipt_number",
        "student_link",
        "colored_amount",
        "payment_month_year",
        "method_badge",
        "colored_status",
        "payment_date",
        "branch",
        "created_by",
    ]
    list_filter = [
        "status",
        "method",
        "branch",
        "payment_year",
        "payment_month",
    ]
    search_fields = [
        "student__first_name",
        "student__last_name",
        "receipt_number",
        "comment",
        "student__parent__phone",
    ]
    readonly_fields = [
        "receipt_number",
        "created_by",
        "confirmed_by",
        "canceled_by",
        "canceled_at",
        "created_at",
        "updated_at",
    ]
    date_hierarchy = "payment_date"
    ordering = ["-created_at"]

    fieldsets = (
        ("Asosiy", {
            "fields": ("student", "branch", "group", "amount", "payment_month", "payment_year", "payment_date")
        }),
        ("To'lov ma'lumotlari", {
            "fields": ("method", "status", "receipt_number", "comment")
        }),
        ("Mas'uliyat", {
            "fields": ("created_by", "confirmed_by", "canceled_by", "canceled_reason", "canceled_at")
        }),
        ("Vaqt", {
            "fields": ("created_at", "updated_at"),
            "classes": ("collapse",),
        }),
    )

    def student_link(self, obj):
        return format_html(
            '<a href="/admin/students/student/{}/change/">{}</a>',
            obj.student_id,
            obj.student.full_name,
        )
    student_link.short_description = "O'quvchi"
    student_link.allow_tags = True

    def colored_amount(self, obj):
        return format_html(
            '<b style="color: #28a745;">{:,.0f} so\'m</b>', obj.amount
        )
    colored_amount.short_description = "Miqdor"

    def payment_month_year(self, obj):
        return f"{obj.payment_month:02d}/{obj.payment_year}"
    payment_month_year.short_description = "Oy/Yil"

    def method_badge(self, obj):
        colors = {
            "CASH": "#28a745",
            "CARD": "#007bff",
            "CLICK": "#fd7e14",
            "PAYME": "#6f42c1",
            "BANK": "#20c997",
        }
        color = colors.get(obj.method, "#6c757d")
        return format_html(
            '<span style="background:{}; color:white; padding:2px 6px; border-radius:4px;">{}</span>',
            color,
            obj.get_method_display(),
        )
    method_badge.short_description = "Usul"

    def colored_status(self, obj):
        colors = {
            PaymentStatus.CONFIRMED: "#28a745",
            PaymentStatus.PENDING: "#ffc107",
            PaymentStatus.CANCELED: "#dc3545",
            PaymentStatus.REFUNDED: "#17a2b8",
        }
        color = colors.get(obj.status, "#6c757d")
        return format_html(
            '<span style="background:{}; color:white; padding:2px 6px; border-radius:4px;">{}</span>',
            color,
            obj.get_status_display(),
        )
    colored_status.short_description = "Holat"

    def delete_model(self, request, obj):
        raise PermissionError("To'lovni o'chirish mumkin emas!")

    def delete_queryset(self, request, queryset):
        raise PermissionError("To'lovlarni o'chirish mumkin emas!")

    def has_delete_permission(self, request, obj=None):
        return False
