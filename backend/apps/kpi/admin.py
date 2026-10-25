from django.contrib import admin
from django.utils.html import format_html

from apps.kpi.models import KPIRecord


@admin.register(KPIRecord)
class KPIRecordAdmin(admin.ModelAdmin):
    list_display = ["employee", "metric_code", "metric_name", "period_display", "target_value", "actual_value", "score_display", "calculated_amount_display", "is_manual_override"]
    list_filter = ["period_year", "metric_code", "is_manual_override"]
    search_fields = ["employee__user__first_name", "employee__user__last_name", "metric_code", "metric_name"]
    ordering = ["-period_year", "-period_month", "employee"]
    readonly_fields = ["created_at"]

    fieldsets = (
        ("Asosiy", {"fields": ("employee", "period_month", "period_year")}),
        ("Metrika", {"fields": ("metric_code", "metric_name", "target_value", "actual_value", "score", "weight", "calculated_amount")}),
        ("Qo'lda o'zgartirish", {"fields": ("is_manual_override", "override_reason", "overridden_by")}),
        ("Vaqt", {"fields": ("created_at",), "classes": ("collapse",)}),
    )

    def period_display(self, obj):
        return f"{obj.period_month:02d}/{obj.period_year}"
    period_display.short_description = "Davr"

    def score_display(self, obj):
        color = "#16a34a" if obj.score >= 80 else "#d97706" if obj.score >= 50 else "#dc2626"
        return format_html(
            '<b style="color:{};">{}</b>',
            color, obj.score,
        )
    score_display.short_description = "Ball"

    def calculated_amount_display(self, obj):
        return format_html("{} so'm", f"{obj.calculated_amount:,.0f}")
    calculated_amount_display.short_description = "Bonus"
