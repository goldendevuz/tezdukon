from django.contrib import admin
from django.utils.html import format_html

from apps.attendance.models import Attendance, AttendanceStatus


@admin.register(Attendance)
class AttendanceAdmin(admin.ModelAdmin):
    list_display = ["student", "group", "lesson_date", "status_badge", "teacher", "parent_notified", "marked_at"]
    list_filter = ["status", "branch", "parent_notified", "lesson_date"]
    search_fields = ["student__first_name", "student__last_name", "group__name"]
    date_hierarchy = "lesson_date"
    ordering = ["-lesson_date", "group"]
    readonly_fields = ["marked_at", "marked_by", "updated_at", "updated_by"]

    fieldsets = (
        ("Dars", {"fields": ("student", "group", "branch", "teacher", "lesson_date")}),
        ("Davomat", {"fields": ("status", "reason", "parent_notified")}),
        ("Tizim", {"fields": ("marked_by", "marked_at", "updated_by", "updated_at"), "classes": ("collapse",)}),
    )

    def status_badge(self, obj):
        colors = {
            AttendanceStatus.PRESENT: "#16a34a",
            AttendanceStatus.ABSENT: "#dc2626",
            AttendanceStatus.EXCUSED: "#d97706",
            AttendanceStatus.UNEXCUSED: "#9f1239",
            AttendanceStatus.LATE: "#0891b2",
        }
        color = colors.get(obj.status, "#6b7280")
        return format_html(
            '<span style="background:{}; color:white; padding:2px 8px; border-radius:4px;">{}</span>',
            color, obj.get_status_display(),
        )
    status_badge.short_description = "Holat"
