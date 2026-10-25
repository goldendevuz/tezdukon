from django.contrib import admin
from django.utils.html import format_html

from apps.billing.models import (
    ExtraService,
    Invoice,
    InvoiceLine,
    StudentService,
    StudentTariff,
    Tariff,
)


@admin.register(Tariff)
class TariffAdmin(admin.ModelAdmin):
    list_display = ("name", "branch", "period", "price_display", "late_fee_percent", "effective_from", "is_active")
    list_filter = ("is_active", "period", "branch")
    search_fields = ("name",)

    @admin.display(description="Narxi")
    def price_display(self, obj):
        return format_html("{} so'm", f"{obj.price:,.0f}")


@admin.register(ExtraService)
class ExtraServiceAdmin(admin.ModelAdmin):
    list_display = ("name", "branch", "period", "price_display", "is_active")
    list_filter = ("is_active", "branch")
    search_fields = ("name",)

    @admin.display(description="Narxi")
    def price_display(self, obj):
        return format_html("{} so'm", f"{obj.price:,.0f}")


@admin.register(StudentTariff)
class StudentTariffAdmin(admin.ModelAdmin):
    list_display = ("student", "tariff", "started_on", "ended_on")
    search_fields = ("student__first_name", "student__last_name")
    autocomplete_fields = ("student",)


@admin.register(StudentService)
class StudentServiceAdmin(admin.ModelAdmin):
    list_display = ("student", "service", "started_on", "ended_on")
    search_fields = ("student__first_name", "student__last_name")
    autocomplete_fields = ("student",)


class InvoiceLineInline(admin.TabularInline):
    model = InvoiceLine
    extra = 0
    readonly_fields = ("kind", "description", "quantity", "unit_price", "amount")
    can_delete = False


@admin.register(Invoice)
class InvoiceAdmin(admin.ModelAdmin):
    list_display = (
        "number", "student", "period_display", "status",
        "total_display", "paid_display", "balance_display", "due_date",
    )
    list_filter = ("status", "branch", "period_year", "period_month")
    search_fields = ("number", "student__first_name", "student__last_name")
    inlines = [InvoiceLineInline]
    readonly_fields = (
        "number", "subtotal", "discount_total", "penalty_total",
        "total", "paid_amount", "sent_at", "paid_at",
    )

    def has_delete_permission(self, request, obj=None):
        # §14.7 — moliyaviy yozuv o'chirilmaydi
        return False

    @admin.display(description="Davr")
    def period_display(self, obj):
        return f"{obj.period_month:02d}.{obj.period_year}"

    @admin.display(description="Jami")
    def total_display(self, obj):
        return format_html("{} so'm", f"{obj.total:,.0f}")

    @admin.display(description="To'langan")
    def paid_display(self, obj):
        return format_html("{} so'm", f"{obj.paid_amount:,.0f}")

    @admin.display(description="Qoldiq")
    def balance_display(self, obj):
        return format_html("{} so'm", f"{obj.balance:,.0f}")
