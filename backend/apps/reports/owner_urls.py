"""Owner Dashboard URL'lari."""

from django.urls import path
from apps.reports.views import (
    OwnerDashboardView,
    OwnerBusinessHealthView,
    OwnerAnalyticsView,
    BranchComparisonView,
    OwnerKPIView,
)

urlpatterns = [
    path("dashboard/", OwnerDashboardView.as_view(), name="owner-dashboard"),
    path("business-health/", OwnerBusinessHealthView.as_view(), name="owner-business-health"),
    path("analytics/", OwnerAnalyticsView.as_view(), name="owner-analytics"),
    path("branch-comparison/", BranchComparisonView.as_view(), name="branch-comparison"),
    path("kpi/", OwnerKPIView.as_view(), name="owner-kpi"),
]
