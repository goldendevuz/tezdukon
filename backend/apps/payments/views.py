"""Payment views."""

from decimal import Decimal

from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.common.permissions import CanCancelPayment, CanManagePayment
from apps.payments.filters import PaymentFilter
from apps.payments.models import Payment, PaymentStatus
from apps.payments.serializers import PaymentCreateSerializer, PaymentSerializer
from apps.payments.services import cancel_payment, create_payment
from apps.users.models import UserRole


class PaymentViewSet(viewsets.ModelViewSet):
    queryset = Payment.objects.select_related(
        "student__parent",
        "student__group",
        "branch",
        "created_by",
        "confirmed_by",
    ).order_by("-created_at")

    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_class = PaymentFilter
    search_fields = ["student__first_name", "student__last_name", "receipt_number", "comment"]
    ordering_fields = ["payment_date", "amount", "created_at"]

    def get_permissions(self):
        if self.action in ("create", "update", "partial_update"):
            return [CanManagePayment()]
        if self.action == "cancel":
            return [CanCancelPayment()]
        return [IsAuthenticated()]

    def get_serializer_class(self):
        if self.action == "create":
            return PaymentCreateSerializer
        return PaymentSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user

        if user.role == UserRole.BRANCH_ADMIN:
            return qs.filter(branch=user.branch)
        elif user.role in (UserRole.TEACHER, UserRole.ASSISTANT_TEACHER):
            return qs.filter(student__group__teacher=user)
        elif user.role == UserRole.PARENT:
            return qs.filter(student__parent__user=user)
        elif user.has_full_access:
            from apps.common.tenancy import scope_to_tenant

            return scope_to_tenant(qs, user)
        return qs.filter(branch=user.branch)

    def create(self, request, *args, **kwargs):
        serializer = PaymentCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        from apps.students.models import Student

        student = Student.objects.get(id=serializer.validated_data["student_id"])
        payment = create_payment(
            student=student,
            amount=serializer.validated_data["amount"],
            payment_month=serializer.validated_data["payment_month"],
            payment_year=serializer.validated_data["payment_year"],
            method=serializer.validated_data["method"],
            created_by=request.user,
            payment_date=serializer.validated_data.get("payment_date"),
            comment=serializer.validated_data.get("comment", ""),
        )

        return Response(PaymentSerializer(payment).data, status=status.HTTP_201_CREATED)

    def destroy(self, request, *args, **kwargs):
        return Response(
            {"detail": "To'lovni o'chirish mumkin emas. /cancel endpointidan foydalaning."},
            status=status.HTTP_405_METHOD_NOT_ALLOWED,
        )

    @action(detail=True, methods=["post"], permission_classes=[CanCancelPayment])
    def cancel(self, request, pk=None):
        payment = self.get_object()
        reason = request.data.get("reason", "")

        if not reason:
            return Response(
                {"detail": "Bekor qilish sababini kiriting."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            payment = cancel_payment(payment, request.user, reason)
            return Response(PaymentSerializer(payment).data)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=False, methods=["get"])
    def summary(self, request):
        """Tushum xulosasi."""
        from apps.payments.services import get_branch_cashbox
        from datetime import date

        today = date.today()
        branch_id = request.query_params.get("branch_id") or (
            request.user.branch_id if not request.user.has_full_access else None
        )

        if not branch_id:
            return Response({"detail": "branch_id kerak"}, status=400)

        data = get_branch_cashbox(int(branch_id), today.year, today.month)
        return Response(data)
