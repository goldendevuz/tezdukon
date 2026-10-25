"""§25 Integratsiyalar API — yetkazish jurnali va provayder holati."""

from django.conf import settings
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.permissions import IsAdmin
from apps.common.tenancy import scope_to_tenant
from apps.integrations.models import DeliveryLog


class DeliveryLogSerializer(serializers.ModelSerializer):
    channel_display = serializers.CharField(source="get_channel_display", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = DeliveryLog
        fields = [
            "id", "channel", "channel_display", "provider", "recipient", "subject",
            "body", "status", "status_display", "provider_message_id", "error",
            "is_sandbox", "created_at",
        ]
        read_only_fields = fields


class DeliveryLogViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = DeliveryLog.objects.order_by("-created_at")
    serializer_class = DeliveryLogSerializer
    permission_classes = [IsAdmin]
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["channel", "status", "provider", "is_sandbox"]

    def get_queryset(self):
        # §2.2 Tenant doirasi (org to'g'ridan-to'g'ri FK)
        return scope_to_tenant(super().get_queryset(), self.request.user, org_path="organization")

    @action(detail=False, methods=["post"])
    def test(self, request):
        """§25 Sinov xabari yuborish (sandbox)."""
        from apps.integrations.services import send_email, send_sms

        channel = request.data.get("channel", "SMS")
        recipient = request.data.get("recipient", "")
        text = request.data.get("text", "Bu — sinov xabari (sandbox).")
        if not recipient:
            raise ValidationError("recipient kerak.")

        org_id = getattr(request.user, "organization_id", None)
        if channel == "EMAIL":
            log = send_email(recipient, "Sinov xabari", text, organization_id=org_id)
        else:
            log = send_sms(recipient, text, organization_id=org_id)
        return Response(DeliveryLogSerializer(log).data, status=201)


class IntegrationStatusView(APIView):
    """§25 Provayderlar holati va rejimi."""

    permission_classes = [IsAdmin]

    def get(self, request):
        from apps.integrations.providers import get_email_provider, get_sms_provider

        sms = get_sms_provider()
        email = get_email_provider()
        # Rejim provayder nomidan aniqlanadi (sandbox-* → sandbox)
        return Response({
            "sms": {
                "provider": sms.name,
                "mode": "sandbox" if sms.name.startswith("sandbox") else "live",
            },
            "email": {
                "provider": email.name,
                "mode": "sandbox" if email.name.startswith("sandbox") else "live",
            },
            "note": "Sandbox rejimida xabarlar tashqariga chiqmaydi, faqat jurnalga yoziladi.",
        })


class DeliveryWebhookView(APIView):
    """§25 Provayder delivery webhook — haqiqiy yetkazilishni tasdiqlaydi."""

    from rest_framework.permissions import AllowAny

    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request, provider):
        from apps.integrations.services import mark_delivered

        msg_id = request.data.get("message_id", "")
        if not msg_id:
            return Response({"ok": False, "error": "message_id kerak"}, status=400)
        ok = mark_delivered(provider, msg_id)
        return Response({"ok": ok})
