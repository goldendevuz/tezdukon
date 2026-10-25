from django.contrib import admin
from django.utils.html import format_html

from apps.schedules.models import LessonInstance, LessonStatus


@admin.register(LessonInstance)
class LessonInstanceAdmin(admin.ModelAdmin):
    list_display = ["group", "teacher", "lesson_date", "start_time", "end_time", "status_badge", "topic", "branch"]
    list_filter = ["status", "branch", "lesson_date"]
    search_fields = ["group__name", "teacher__first_name", "teacher__last_name", "topic"]
    date_hierarchy = "lesson_date"
    ordering = ["-lesson_date", "start_time"]
    readonly_fields = ["created_at", "updated_at"]

    fieldsets = (
        ("Dars", {"fields": ("group", "branch", "teacher", "substitute_teacher", "room")}),
        ("Vaqt", {"fields": ("lesson_date", "start_time", "end_time", "status")}),
        ("Kontent", {"fields": ("topic", "homework", "notes")}),
        ("Bekor qilish", {"fields": ("cancel_reason",)}),
        ("Tizim", {"fields": ("created_at", "updated_at"), "classes": ("collapse",)}),
    )

    def status_badge(self, obj):
        colors = {
            LessonStatus.SCHEDULED: "#0891b2",
            LessonStatus.COMPLETED: "#16a34a",
            LessonStatus.CANCELED: "#dc2626",
            LessonStatus.RESCHEDULED: "#d97706",
        }
        color = colors.get(obj.status, "#6b7280")
        return format_html(
            '<span style="background:{}; color:white; padding:2px 8px; border-radius:4px;">{}</span>',
            color, obj.get_status_display(),
        )
    status_badge.short_description = "Holat"
