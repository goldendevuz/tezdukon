"""Student Django Admin."""

from django.contrib import admin
from django.utils.html import format_html

from apps.payments.services import calculate_student_debt
from apps.students.models import Student, StudentStatus


@admin.register(Student)
class StudentAdmin(admin.ModelAdmin):
    list_display = [
        "full_name",
        "colored_status",
        "group",
        "branch",
        "parent_phone",
        "debt_badge",
        "enrollment_date",
    ]
    list_filter = ["status", "branch", "group__course", "gender"]
    search_fields = [
        "first_name",
        "last_name",
        "phone",
        "parent__phone",
        "parent__full_name",
    ]
    date_hierarchy = "enrollment_date"
    ordering = ["last_name", "first_name"]

    def parent_phone(self, obj):
        return obj.parent.phone if obj.parent else "—"
    parent_phone.short_description = "Telefon"

    def debt_badge(self, obj):
        try:
            info = calculate_student_debt(obj)
            debt = info["debt"]
            if debt > 0:
                return format_html(
                    '<span style="background:#dc3545; color:white; padding:2px 6px; border-radius:4px;">'
                    '{:,.0f} so\'m</span>',
                    debt,
                )
            return format_html(
                '<span style="background:#28a745; color:white; padding:2px 6px; border-radius:4px;">To\'langan</span>'
            )
        except Exception:
            return "—"
    debt_badge.short_description = "Qarz holati"

    def colored_status(self, obj):
        colors = {
            StudentStatus.ACTIVE: "#28a745",
            StudentStatus.PAUSED: "#ffc107",
            StudentStatus.LEFT: "#dc3545",
            StudentStatus.TRIAL: "#17a2b8",
            StudentStatus.ARCHIVED: "#6c757d",
        }
        color = colors.get(obj.status, "#6c757d")
        return format_html(
            '<span style="background:{}; color:white; padding:2px 6px; border-radius:4px;">{}</span>',
            color,
            obj.get_status_display(),
        )
    colored_status.short_description = "Holat"
