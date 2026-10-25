from django.contrib import admin

from apps.integrations.models import DeliveryLog


@admin.register(DeliveryLog)
class DeliveryLogAdmin(admin.ModelAdmin):
    list_display = ("channel", "recipient", "provider", "status", "is_sandbox", "created_at")
    list_filter = ("channel", "status", "is_sandbox", "provider")
    search_fields = ("recipient", "provider_message_id")
    readonly_fields = [f.name for f in DeliveryLog._meta.fields]

    def has_add_permission(self, request):
        return False
