from django.contrib import admin

from apps.ai_assistant.models import Conversation, Message, PendingAction


class MessageInline(admin.TabularInline):
    model = Message
    extra = 0
    readonly_fields = ("role", "content", "tool_used", "engine", "created_at")
    can_delete = False


@admin.register(Conversation)
class ConversationAdmin(admin.ModelAdmin):
    list_display = ("id", "title", "user", "updated_at")
    search_fields = ("title", "user__phone")
    inlines = [MessageInline]


@admin.register(PendingAction)
class PendingActionAdmin(admin.ModelAdmin):
    list_display = ("action_type", "user", "level", "status", "created_at", "resolved_at")
    list_filter = ("status", "level", "action_type")
    readonly_fields = ("user", "action_type", "level", "description", "preview", "payload")
