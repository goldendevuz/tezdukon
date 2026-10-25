"""
§21 AI yordamchi API.

Ruxsat: faqat boshqaruv rollari (egasi, super admin, filial admini, admin,
buxgalter, HR). Tarbiyachi va ota-ona AI yordamchiga kira olmaydi.
"""

from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.ai_assistant.engine import (
    engine_mode,
    execute_pending_action,
    process_message,
    reject_pending_action,
)
from apps.ai_assistant.models import Conversation, Message, PendingAction
from apps.ai_assistant.serializers import (
    ConversationSerializer,
    MessageSerializer,
    PendingActionSerializer,
    SendMessageSerializer,
)
from apps.users.models import UserRole

AI_ROLES = (
    UserRole.OWNER,
    UserRole.SUPER_ADMIN,
    UserRole.BRANCH_ADMIN,
    UserRole.ADMIN,
    UserRole.ACCOUNTANT,
    UserRole.HR_MANAGER,
)


class AIPermission(IsAuthenticated):
    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        return request.user.role in AI_ROLES


class ConversationViewSet(viewsets.ModelViewSet):
    serializer_class = ConversationSerializer
    permission_classes = [AIPermission]

    def get_queryset(self):
        # §21.7 xotira foydalanuvchi doirasida
        return Conversation.objects.filter(user=self.request.user)

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    @action(detail=True, methods=["get"])
    def messages(self, request, pk=None):
        conv = self.get_object()
        return Response(MessageSerializer(conv.messages.all(), many=True).data)

    @action(detail=False, methods=["post"], url_path="send")
    def send(self, request):
        """Xabar yuboradi — mavjud yoki yangi suhbatда."""
        s = SendMessageSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        data = s.validated_data

        conv_id = data.get("conversation")
        if conv_id:
            try:
                conv = Conversation.objects.get(pk=conv_id, user=request.user)
            except Conversation.DoesNotExist:
                raise ValidationError("Suhbat topilmadi.")
        else:
            title = data["message"][:60]
            conv = Conversation.objects.create(user=request.user, title=title)

        reply = process_message(conv, request.user, data["message"])
        return Response({
            "conversation": conv.id,
            "reply": MessageSerializer(reply).data,
        })


class PendingActionViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = PendingActionSerializer
    permission_classes = [AIPermission]

    def get_queryset(self):
        return PendingAction.objects.filter(user=self.request.user)

    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        """§21.5 Amalni tasdiqlab bajaradi."""
        result = execute_pending_action(self.get_object(), request.user)
        return Response(PendingActionSerializer(result).data)

    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        result = reject_pending_action(self.get_object(), request.user)
        return Response(PendingActionSerializer(result).data)


class AIStatusView(APIView):
    permission_classes = [AIPermission]

    def get(self, request):
        return Response({
            "mode": engine_mode(),
            "examples": [
                "Qaysi filialda qarzdorlik eng ko'p?",
                "Oxirgi 3 oyda bolalar soni qanday o'zgardi?",
                "Bugun kelmaganlarning ota-onalariga xabar tayyorla.",
                "Keyingi oy tushum prognozini tuz.",
                "Lead konversiyasi qanday?",
                "Haftalik direktor hisobotini tayyorla.",
            ],
        })
