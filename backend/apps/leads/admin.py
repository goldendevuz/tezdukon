from django.contrib import admin
from django.utils.html import format_html

from apps.leads.models import Lead, LeadStatus, LeadStatusHistory


class LeadStatusHistoryInline(admin.TabularInline):
    model = LeadStatusHistory
    extra = 0
    readonly_fields = ["old_status", "new_status", "changed_by", "comment", "created_at"]
    can_delete = False

    def has_add_permission(self, request, obj=None):
        return False


@admin.register(Lead)
class LeadAdmin(admin.ModelAdmin):
    list_display = ["full_name", "phone", "branch", "status_badge", "source_badge", "assigned_to", "follow_up_date", "created_at"]
    list_filter = ["status", "source", "branch", "assigned_to"]
    search_fields = ["first_name", "last_name", "phone", "parent_name"]
    date_hierarchy = "created_at"
    ordering = ["-created_at"]
    readonly_fields = ["created_at", "updated_at", "converted_at"]
    inlines = [LeadStatusHistoryInline]

    fieldsets = (
        ("Asosiy", {"fields": ("first_name", "last_name", "phone", "parent_name", "branch")}),
        ("CRM", {"fields": ("status", "source", "assigned_to", "interested_course")}),
        ("Rejalar", {"fields": ("follow_up_date", "trial_date")}),
        ("Konversiya", {"fields": ("converted_at", "converted_student")}),
        ("Izoh", {"fields": ("comment",)}),
        ("Vaqt", {"fields": ("created_at", "updated_at"), "classes": ("collapse",)}),
    )

    def full_name(self, obj):
        return f"{obj.first_name} {obj.last_name}".strip()
    full_name.short_description = "Ism"

    def status_badge(self, obj):
        colors = {
            LeadStatus.NEW: "#0891b2",
            LeadStatus.CONTACTED: "#7c3aed",
            LeadStatus.TRIAL_SCHEDULED: "#d97706",
            LeadStatus.TRIAL_ATTENDED: "#059669",
            LeadStatus.TRIAL_MISSED: "#dc2626",
            LeadStatus.CONVERTED: "#16a34a",
            LeadStatus.REJECTED: "#6b7280",
            LeadStatus.ARCHIVED: "#374151",
        }
        color = colors.get(obj.status, "#6b7280")
        return format_html(
            '<span style="background:{}; color:white; padding:2px 8px; border-radius:4px;">{}</span>',
            color, obj.get_status_display(),
        )
    status_badge.short_description = "Holat"

    def source_badge(self, obj):
        icons = {
            "INSTAGRAM": "📸",
            "TELEGRAM": "✈️",
            "WEBSITE": "🌐",
            "WALK_IN": "🚶",
            "REFERRAL": "👥",
            "CALL": "📞",
            "ADS": "📢",
            "OTHER": "❓",
        }
        icon = icons.get(obj.source, "")
        return f"{icon} {obj.get_source_display()}"
    source_badge.short_description = "Manba"
