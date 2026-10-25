from django.urls import path

from .views import (
    CashboxView, DailyReportView, DebtorsView, MonthlyReportView,
    ReportCatalogView, ReportDataView, ReportExportView,
)

urlpatterns = [
    path("daily/", DailyReportView.as_view(), name="report-daily"),
    path("monthly/", MonthlyReportView.as_view(), name="report-monthly"),
    path("cashbox/", CashboxView.as_view(), name="report-cashbox"),
    path("debtors/", DebtorsView.as_view(), name="report-debtors"),
    path("catalog/", ReportCatalogView.as_view(), name="report-catalog"),
    path("data/", ReportDataView.as_view(), name="report-data"),
    path("export/", ReportExportView.as_view(), name="report-export"),
]
