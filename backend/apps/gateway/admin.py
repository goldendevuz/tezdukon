from django.contrib import admin

from apps.gateway.models import PaymentTransaction, WebhookEvent


@admin.register(PaymentTransaction)
class PaymentTransactionAdmin(admin.ModelAdmin):
    list_display = (
        "order_id", "provider", "student", "amount", "state",
        "refunded_amount", "paid_at", "created_at",
    )
    list_filter = ("provider", "state")
    search_fields = ("order_id", "provider_transaction_id", "student__first_name", "student__last_name")
    readonly_fields = (
        "provider", "invoice", "student", "amount", "order_id",
        "provider_transaction_id", "payment", "paid_at", "created_at",
    )

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(WebhookEvent)
class WebhookEventAdmin(admin.ModelAdmin):
    list_display = ("provider", "event_id", "transaction", "processed", "result_note", "created_at")
    list_filter = ("provider", "processed")
    search_fields = ("event_id",)
    readonly_fields = ("provider", "event_id", "transaction", "payload", "processed", "result_note", "created_at")

    def has_delete_permission(self, request, obj=None):
        return False
