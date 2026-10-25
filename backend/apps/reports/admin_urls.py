"""Admin Dashboard URL'lari."""

from django.urls import path
from apps.reports.views import (
    AdminDashboardView,
    DailyReportView,
    MonthlyReportView,
    CashboxView,
    DebtorsView,
)

urlpatterns = [
    path("dashboard/", AdminDashboardView.as_view(), name="admin-dashboard"),
    path("reports/daily/", DailyReportView.as_view(), name="admin-daily-report"),
    path("reports/monthly/", MonthlyReportView.as_view(), name="admin-monthly-report"),
    path("finance/cashbox/", CashboxView.as_view(), name="admin-cashbox"),
    path("finance/debts/", DebtorsView.as_view(), name="admin-debtors"),
]
