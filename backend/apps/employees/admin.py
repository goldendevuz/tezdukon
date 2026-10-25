from django.contrib import admin
from django.utils.html import format_html

from apps.employees.models import Employee, EmployeeStatus, SalaryType


@admin.register(Employee)
class EmployeeAdmin(admin.ModelAdmin):
    list_display = ["get_full_name", "position", "branch", "salary_type_badge", "status_badge", "hire_date", "base_salary_display"]
    list_filter = ["status", "salary_type", "branch"]
    search_fields = ["user__first_name", "user__last_name", "user__phone", "position"]
    ordering = ["user__last_name", "user__first_name"]
    readonly_fields = ["created_at", "updated_at"]
    autocomplete_fields = ["user", "branch", "salary_scheme"]

    fieldsets = (
        ("Foydalanuvchi", {"fields": ("user", "branch", "position")}),
        ("Holat va sana", {"fields": ("status", "hire_date", "fire_date")}),
        ("Maosh — asosiy", {
            "fields": ("salary_type", "base_salary", "per_lesson_rate", "per_child_rate", "hourly_rate", "revenue_percent", "kpi_enabled"),
            "description": "Oddiy maosh: turini tanlang. KPI bonusini qo'shish uchun 'kpi_enabled' ni yoqing.",
        }),
        ("Maosh — sxema (ixtiyoriy, B/C)", {
            "fields": ("salary_scheme",),
            "description": "Sxema tanlansa, maosh yuqoridagi turdan qat'i nazar SHU sxema komponentlari yig'indisi bilan hisoblanadi.",
        }),
        ("Qo'shimcha", {"fields": ("passport_number", "emergency_contact", "notes")}),
        ("Vaqt", {"fields": ("created_at", "updated_at"), "classes": ("collapse",)}),
    )

    def get_full_name(self, obj):
        return obj.user.full_name
    get_full_name.short_description = "Ism"

    def status_badge(self, obj):
        colors = {
            EmployeeStatus.ACTIVE: "#16a34a",
            EmployeeStatus.ON_VACATION: "#0891b2",
            EmployeeStatus.SUSPENDED: "#d97706",
            EmployeeStatus.FIRED: "#dc2626",
            EmployeeStatus.ARCHIVED: "#6b7280",
        }
        color = colors.get(obj.status, "#6b7280")
        return format_html(
            '<span style="background:{}; color:white; padding:2px 8px; border-radius:4px;">{}</span>',
            color, obj.get_status_display(),
        )
    status_badge.short_description = "Holat"

    def salary_type_badge(self, obj):
        labels = {
            SalaryType.FIXED: "Belgilangan",
            SalaryType.PER_CHILD: "Bola soni",
            SalaryType.HOURLY: "Soatlik",
            SalaryType.PER_LESSON: "Dars uchun",
            SalaryType.PERCENTAGE: "Foiz",
            SalaryType.KPI_BASED: "KPI",
            SalaryType.MIXED: "Aralash",
        }
        return labels.get(obj.salary_type, obj.salary_type)
    salary_type_badge.short_description = "Maosh turi"

    def base_salary_display(self, obj):
        return format_html("<b>{} so'm</b>", f"{obj.base_salary:,.0f}")
    base_salary_display.short_description = "Asosiy maosh"
