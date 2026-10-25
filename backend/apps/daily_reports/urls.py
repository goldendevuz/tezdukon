from django.urls import include, path
from rest_framework.routers import DefaultRouter

from apps.daily_reports.views import DailyReportViewSet

router = DefaultRouter()
router.register("", DailyReportViewSet, basename="daily-reports")
urlpatterns = [path("", include(router.urls))]
