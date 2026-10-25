from django.urls import path
from rest_framework.routers import DefaultRouter

from apps.integrations.views import (
    DeliveryLogViewSet,
    DeliveryWebhookView,
    IntegrationStatusView,
)

router = DefaultRouter()
router.register("deliveries", DeliveryLogViewSet, basename="delivery")

urlpatterns = [
    path("status/", IntegrationStatusView.as_view(), name="integration-status"),
    path("webhook/<str:provider>/", DeliveryWebhookView.as_view(), name="delivery-webhook"),
    *router.urls,
]
