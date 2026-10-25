from django.urls import path
from rest_framework.routers import DefaultRouter

from apps.ai_assistant.views import (
    AIStatusView,
    ConversationViewSet,
    PendingActionViewSet,
)

router = DefaultRouter()
router.register("conversations", ConversationViewSet, basename="ai-conversation")
router.register("actions", PendingActionViewSet, basename="ai-action")

urlpatterns = [
    path("status/", AIStatusView.as_view(), name="ai-status"),
    *router.urls,
]
