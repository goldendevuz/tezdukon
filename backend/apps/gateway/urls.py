from django.urls import path
from rest_framework.routers import DefaultRouter

from apps.gateway.views import GatewayWebhookView, PaymentTransactionViewSet

router = DefaultRouter()
router.register("transactions", PaymentTransactionViewSet, basename="gateway-transaction")

urlpatterns = [
    path("webhook/<str:provider>/", GatewayWebhookView.as_view(), name="gateway-webhook"),
    *router.urls,
]
