from django.contrib import admin
from django.utils.html import format_html

from apps.payroll.models import Salary, SalaryStatus


@admin.register(Salary)
class SalaryAdmin(admin.ModelAdmin):
    list_display = ["employee", "branch", "period_display", "final_amount_display", "status_badge", "paid_at"]
    list_filter = ["status", "branch", "period_year"]
    search_fields = ["employee__user__first_name", "employee__user__last_name"]
    ordering = ["-period_year", "-period_month"]
    readonly_fields = ["created_at", "updated_at", "calculated_by", "calculated_at", "approved_by", "approved_at", "paid_by", "paid_at"]

    fieldsets = (
        ("Asosiy", {"fields": ("employee", "branch", "period_month", "period_year")}),
        ("Hisob", {"fields": ("base_amount", "lesson_bonus", "kpi_bonus", "other_bonus", "penalty", "final_amount")}),
        ("Holat", {"fields": ("status", "comment")}),
        ("Mas'uliyat", {"fields": ("calculated_by", "calculated_at", "approved_by", "approved_at", "paid_by", "paid_at")}),
        ("Tafsilot", {"fields": ("calculation_details",), "classes": ("collapse",)}),
        ("Vaqt", {"fields": ("created_at", "updated_at"), "classes": ("collapse",)}),
    )

    def has_delete_permission(self, request, obj=None):
        return False

    def period_display(self, obj):
        return f"{obj.period_month:02d}/{obj.period_year}"
    period_display.short_description = "Davr"

    def final_amount_display(self, obj):
        return format_html("<b style='color:#16a34a;'>{} so'm</b>", f"{obj.final_amount:,.0f}")
    final_amount_display.short_description = "Yakuniy maosh"

    def status_badge(self, obj):
        colors = {
            SalaryStatus.DRAFT: "#6b7280",
            SalaryStatus.CALCULATED: "#0891b2",
            SalaryStatus.APPROVED: "#7c3aed",
            SalaryStatus.PAID: "#16a34a",
            SalaryStatus.CANCELED: "#dc2626",
        }
        color = colors.get(obj.status, "#6b7280")
        return format_html(
            '<span style="background:{}; color:white; padding:2px 8px; border-radius:4px;">{}</span>',
            color, obj.get_status_display(),
        )
    status_badge.short_description = "Holat"


from apps.payroll.models import SalaryAdvance, StaffAttendance


@admin.register(StaffAttendance)
class StaffAttendanceAdmin(admin.ModelAdmin):
    list_display = ("employee", "work_date", "status", "hours_worked", "check_in", "check_out")
    list_filter = ("status", "branch")
    search_fields = ("employee__user__first_name", "employee__user__last_name")
    date_hierarchy = "work_date"


@admin.register(SalaryAdvance)
class SalaryAdvanceAdmin(admin.ModelAdmin):
    list_display = ("employee", "amount", "period_month", "period_year", "status", "given_date")
    list_filter = ("status", "period_year")
    search_fields = ("employee__user__first_name", "employee__user__last_name")


from apps.payroll.models import SalaryScheme, SchemeComponent


class SchemeComponentInline(admin.TabularInline):
    model = SchemeComponent
    extra = 1
    fields = ("kind", "rate", "label")


@admin.register(SalaryScheme)
class SalarySchemeAdmin(admin.ModelAdmin):
    """§14.6 (B/C) Nomlangan, qayta ishlatiladigan maosh sxemalari."""
    list_display = ("name", "components_summary", "employee_count", "is_active")
    list_filter = ("is_active",)
    search_fields = ("name", "description")
    inlines = [SchemeComponentInline]
    fields = ("name", "description", "is_active")

    def components_summary(self, obj):
        parts = [f"{c.get_kind_display()}: {c.rate:,.0f}" for c in obj.components.all()]
        return " + ".join(parts) or "—"
    components_summary.short_description = "Komponentlar"

    def employee_count(self, obj):
        return obj.employees.count()
    employee_count.short_description = "Xodimlar"
