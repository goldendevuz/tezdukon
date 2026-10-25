from django.contrib import admin
from django.utils.html import format_html

from apps.groups.models import Group, GroupSchedule, GroupStatus


class GroupScheduleInline(admin.TabularInline):
    model = GroupSchedule
    extra = 0
    fields = ["weekday", "start_time", "end_time", "room", "effective_from", "effective_to"]


@admin.register(Group)
class GroupAdmin(admin.ModelAdmin):
    list_display = ["name", "branch", "course", "teacher", "status_badge", "monthly_fee_display", "capacity", "start_date"]
    list_filter = ["status", "branch", "course"]
    search_fields = ["name", "teacher__first_name", "teacher__last_name", "branch__name"]
    ordering = ["branch", "name"]
    readonly_fields = ["created_at", "updated_at"]
    inlines = [GroupScheduleInline]

    fieldsets = (
        ("Asosiy", {"fields": ("name", "branch", "course", "status")}),
        ("O'qituvchilar", {"fields": ("teacher", "assistant_teacher")}),
        ("Moliya", {"fields": ("monthly_fee", "capacity")}),
        ("Sana va xona", {"fields": ("start_date", "end_date", "room")}),
        ("Izoh", {"fields": ("notes",)}),
        ("Vaqt", {"fields": ("created_at", "updated_at"), "classes": ("collapse",)}),
    )

    def status_badge(self, obj):
        colors = {
            GroupStatus.PLANNED: "#0891b2",
            GroupStatus.ACTIVE: "#16a34a",
            GroupStatus.PAUSED: "#d97706",
            GroupStatus.COMPLETED: "#6b7280",
            GroupStatus.ARCHIVED: "#374151",
        }
        color = colors.get(obj.status, "#6b7280")
        return format_html(
            '<span style="background:{}; color:white; padding:2px 8px; border-radius:4px;">{}</span>',
            color, obj.get_status_display(),
        )
    status_badge.short_description = "Holat"

    def monthly_fee_display(self, obj):
        return format_html("<b>{} so'm</b>", f"{obj.monthly_fee:,.0f}")
    monthly_fee_display.short_description = "Oylik to'lov"


@admin.register(GroupSchedule)
class GroupScheduleAdmin(admin.ModelAdmin):
    list_display = ["group", "get_weekday_display", "start_time", "end_time", "room", "effective_from"]
    list_filter = ["weekday", "group__branch"]
    search_fields = ["group__name"]
    ordering = ["weekday", "start_time"]
