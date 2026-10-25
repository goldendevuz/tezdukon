from django.urls import include, path
from rest_framework.routers import DefaultRouter

from apps.payroll.views import (
    SalaryAdvanceViewSet,
    SalarySchemeViewSet,
    SalaryViewSet,
    StaffAttendanceViewSet,
)

router = DefaultRouter()
router.register("staff-attendance", StaffAttendanceViewSet, basename="staff-attendance")
router.register("advances", SalaryAdvanceViewSet, basename="salary-advance")
router.register("schemes", SalarySchemeViewSet, basename="salary-scheme")
router.register("", SalaryViewSet, basename="salary")

urlpatterns = [path("", include(router.urls))]
