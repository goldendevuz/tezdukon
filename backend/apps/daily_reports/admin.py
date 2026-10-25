from django.contrib import admin

from apps.daily_reports.models import DailyReport


@admin.register(DailyReport)
class DailyReportAdmin(admin.ModelAdmin):
    list_display = ["student", "report_date", "status", "mood", "created_by"]
    list_filter = ["status", "report_date", "branch", "mood"]
    search_fields = ["student__first_name", "student__last_name"]
    date_hierarchy = "report_date"
    autocomplete_fields = ["student"]
