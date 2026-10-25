from django.urls import include, path
from rest_framework.routers import DefaultRouter
from apps.groups.views import GroupViewSet

router = DefaultRouter()
router.register("", GroupViewSet, basename="group")
urlpatterns = [path("", include(router.urls))]
