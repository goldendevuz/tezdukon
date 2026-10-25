from django.urls import include, path
from rest_framework.routers import DefaultRouter
from apps.kpi.views import KPIViewSet

router = DefaultRouter()
router.register("", KPIViewSet, basename="kpi")
urlpatterns = [path("", include(router.urls))]
