from django.urls import include, path
from rest_framework.routers import DefaultRouter
from apps.parents.admin_views import ParentAdminViewSet

router = DefaultRouter()
router.register("", ParentAdminViewSet, basename="parents-admin")
urlpatterns = [path("", include(router.urls))]
