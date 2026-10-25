from django.contrib import admin
from django.utils.html import format_html

from apps.parents.models import Parent


@admin.register(Parent)
class ParentAdmin(admin.ModelAdmin):
    list_display = ["full_name", "phone", "secondary_phone", "telegram_status", "is_active", "created_at"]
    list_filter = ["is_active", "notify_attendance", "notify_payment", "telegram_enabled"]
    search_fields = ["full_name", "phone", "secondary_phone", "telegram_username"]
    ordering = ["full_name"]
    readonly_fields = ["created_at", "updated_at"]

    fieldsets = (
        ("Asosiy", {"fields": ("user", "full_name", "is_active")}),
        ("Aloqa", {"fields": ("phone", "secondary_phone", "address")}),
        ("Telegram", {"fields": ("telegram_chat_id", "telegram_username", "telegram_enabled")}),
        ("Bildirishnomalar", {"fields": ("notify_attendance", "notify_payment", "notify_debt", "notify_teacher_message")}),
        ("Vaqt", {"fields": ("created_at", "updated_at"), "classes": ("collapse",)}),
    )

    def telegram_status(self, obj):
        if obj.telegram_chat_id:
            return format_html(
                '<span style="background:#0891b2;color:white;padding:2px 8px;border-radius:4px;">✈️ Ulangan</span>'
            )
        return format_html(
            '<span style="background:#6b7280;color:white;padding:2px 8px;border-radius:4px;">Ulanmagan</span>'
        )
    telegram_status.short_description = "Telegram"
