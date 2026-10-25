from django.urls import include, path
from rest_framework.routers import DefaultRouter
from apps.schedules.views import LessonInstanceViewSet

router = DefaultRouter()
router.register("", LessonInstanceViewSet, basename="schedule")
urlpatterns = [path("", include(router.urls))]
