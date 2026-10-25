"""
§14.3 To'lov shlyuzi API.

- Tranzaksiya yaratish / ro'yxat: moliyaviy xodim (yoki ota-ona o'z farzandi uchun).
- Webhook: provayder chaqiradi — autentifikatsiyasiz, imzo bilan himoyalangan.
- Simulyatsiya: sandbox test tugmasi — faqat moliyaviy xodim.
- Refund: faqat moliyaviy xodim.
"""

from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.gateway.models import PaymentTransaction
from apps.gateway.serializers import (
    CreateTransactionSerializer,
    PaymentTransactionSerializer,
    RefundSerializer,
    SimulateSerializer,
)
from apps.gateway.services import (
    create_transaction,
    process_webhook,
    refund_transaction,
    simulate_payment,
)
from apps.users.models import UserRole

FINANCE_ROLES = (
    UserRole.OWNER,
    UserRole.SUPER_ADMIN,
    UserRole.BRANCH_ADMIN,
    UserRole.ACCOUNTANT,
)


class PaymentTransactionViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = PaymentTransaction.objects.select_related(
        "invoice", "student", "payment"
    ).order_by("-created_at")
    serializer_class = PaymentTransactionSerializer
    permission_classes = [IsAuthenticated]
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["provider", "state", "invoice", "student"]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if user.role == UserRole.PARENT:
            return qs.filter(student__parent__user=user)
        if user.has_full_access:
            from apps.common.tenancy import scope_to_tenant
            return scope_to_tenant(qs, user, branch_path="invoice__branch")
        if user.branch_id:
            return qs.filter(invoice__branch_id=user.branch_id)
        return qs.none()

    def _assert_finance(self):
        if self.request.user.role not in FINANCE_ROLES:
            raise PermissionDenied("Bu amal uchun moliyaviy ruxsat kerak.")

    @action(detail=False, methods=["post"])
    def create_link(self, request):
        """Hisob-faktura uchun to'lov havolasi yaratadi (§14.3 to'lov havolasi)."""
        from apps.billing.models import Invoice

        s = CreateTransactionSerializer(data=request.data)
        s.is_valid(raise_exception=True)

        try:
            invoice = Invoice.objects.select_related("student", "branch").get(pk=s.validated_data["invoice"])
        except Invoice.DoesNotExist:
            raise ValidationError("Hisob-faktura topilmadi.")

        user = request.user
        # Ota-ona faqat o'z farzandi uchun havola so'raydi
        if user.role == UserRole.PARENT:
            if not (invoice.student.parent_id and invoice.student.parent.user_id == user.id):
                raise PermissionDenied("Bu bola sizning farzandingiz emas.")
        elif user.role not in FINANCE_ROLES:
            raise PermissionDenied("Bu amal uchun ruxsat yo'q.")

        txn = create_transaction(invoice, s.validated_data["provider"], user=user)
        return Response(PaymentTransactionSerializer(txn).data, status=201)

    @action(detail=True, methods=["post"])
    def simulate(self, request, pk=None):
        """Sandbox: provayder to'lovini taqlid qiladi (dev/demo uchun)."""
        self._assert_finance()
        s = SimulateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        result = simulate_payment(self.get_object(), s.validated_data["event"])
        txn = PaymentTransaction.objects.get(pk=pk)
        return Response({"result": result, "transaction": PaymentTransactionSerializer(txn).data})

    @action(detail=True, methods=["post"])
    def refund(self, request, pk=None):
        self._assert_finance()
        s = RefundSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        txn = refund_transaction(
            self.get_object(), s.validated_data["amount"], request.user, s.validated_data["reason"],
        )
        return Response(PaymentTransactionSerializer(txn).data)


class GatewayWebhookView(APIView):
    """
    §14.3 Provayder webhook qabul qiluvchisi. Autentifikatsiyasiz —
    imzo (`X-Gateway-Signature` sarlavhasi) orqali himoyalangan; idempotent.

    POST /api/gateway/webhook/<provider>/
    """

    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request, provider):
        provider = provider.upper()
        signature = request.headers.get("X-Gateway-Signature", "")
        try:
            result = process_webhook(provider, request.data, signature)
        except ValueError as e:
            return Response({"ok": False, "error": str(e)}, status=400)
        return Response(result)
