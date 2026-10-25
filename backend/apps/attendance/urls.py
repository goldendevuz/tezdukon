from django.urls import include, path
from rest_framework.routers import DefaultRouter
from apps.attendance.views import AttendanceViewSet

router = DefaultRouter()
router.register("", AttendanceViewSet, basename="attendance")
urlpatterns = [path("", include(router.urls))]
