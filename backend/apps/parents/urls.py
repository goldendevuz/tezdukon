"""Parent (ota-ona) URL'lari."""

from django.urls import path
from apps.parents.views import (
    ParentDashboardView,
    ParentChildPaymentView,
    ParentChildAttendanceView,
)

urlpatterns = [
    path("dashboard/", ParentDashboardView.as_view(), name="parent-dashboard"),
    path("children/<int:child_id>/payment-status/", ParentChildPaymentView.as_view(), name="parent-child-payment"),
    path("children/<int:child_id>/attendance/", ParentChildAttendanceView.as_view(), name="parent-child-attendance"),
]
