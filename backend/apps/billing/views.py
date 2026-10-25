"""
§14.1–14.2 Moliya API.

Yozish: egasi, super admin, filial admini, buxgalter.
O'qish: xodimlar filial doirasida; ota-ona faqat o'z farzandining
YUBORILGAN (yoki keyingi holatdagi) hisob-fakturalarini ko'radi.
"""

from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.billing.models import (
    ExtraService,
    Invoice,
    InvoiceStatus,
    StudentService,
    StudentTariff,
    Tariff,
)
from apps.billing.serializers import (
    CancelInvoiceSerializer,
    ExtraServiceSerializer,
    GenerateInvoiceSerializer,
    InvoiceSerializer,
    RecalculateSerializer,
    StudentServiceSerializer,
    StudentTariffSerializer,
    TariffSerializer,
)
from apps.billing.services import (
    apply_late_penalty,
    cancel_invoice,
    generate_invoice,
    generate_month_invoices,
    issue_invoice,
    send_invoice,
)
from apps.billing.services import get_debt_aging, recalculate_for_absence
from apps.users.models import UserRole

#: Moliyaviy yozuvlarni boshqara oladigan rollar
FINANCE_ROLES = (
    UserRole.OWNER,
    UserRole.SUPER_ADMIN,
    UserRole.BRANCH_ADMIN,
    UserRole.ACCOUNTANT,
)

#: Ota-ona ko'radigan statuslar — qoralama ko'rinmaydi
PARENT_VISIBLE_STATUSES = (
    InvoiceStatus.SENT,
    InvoiceStatus.PARTIALLY_PAID,
    InvoiceStatus.PAID,
    InvoiceStatus.OVERDUE,
    InvoiceStatus.REFUNDED,
)


class FinanceWriteGuardMixin:
    permission_classes = [IsAuthenticated]

    def _assert_finance(self):
        if self.request.user.role not in FINANCE_ROLES:
            raise PermissionDenied("Bu amal uchun moliyaviy ruxsat kerak.")

    def create(self, request, *args, **kwargs):
        self._assert_finance()
        return super().create(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        self._assert_finance()
        return super().update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        self._assert_finance()
        return super().destroy(request, *args, **kwargs)


class TariffViewSet(FinanceWriteGuardMixin, viewsets.ModelViewSet):
    queryset = Tariff.objects.select_related("branch")
    serializer_class = TariffSerializer
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["branch", "is_active", "period"]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if user.role == UserRole.PARENT:
            raise PermissionDenied("Ruxsat yo'q.")
        if not user.has_full_access and user.branch_id:
            # Filial tariflari + barcha filiallarga tegishlilari
            return qs.filter(branch_id__in=[user.branch_id, None])
        return qs


class ExtraServiceViewSet(FinanceWriteGuardMixin, viewsets.ModelViewSet):
    queryset = ExtraService.objects.select_related("branch")
    serializer_class = ExtraServiceSerializer
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["branch", "is_active"]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if user.role == UserRole.PARENT:
            raise PermissionDenied("Ruxsat yo'q.")
        if not user.has_full_access and user.branch_id:
            return qs.filter(branch_id__in=[user.branch_id, None])
        return qs


class StudentTariffViewSet(FinanceWriteGuardMixin, viewsets.ModelViewSet):
    queryset = StudentTariff.objects.select_related("student", "tariff")
    serializer_class = StudentTariffSerializer
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["student", "tariff"]

    def get_queryset(self):
        user = self.request.user
        if user.role == UserRole.PARENT:
            raise PermissionDenied("Ruxsat yo'q.")
        return super().get_queryset()


class StudentServiceViewSet(FinanceWriteGuardMixin, viewsets.ModelViewSet):
    queryset = StudentService.objects.select_related("student", "service")
    serializer_class = StudentServiceSerializer
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["student", "service"]

    def get_queryset(self):
        user = self.request.user
        if user.role == UserRole.PARENT:
            raise PermissionDenied("Ruxsat yo'q.")
        return super().get_queryset()


class InvoiceViewSet(viewsets.ReadOnlyModelViewSet):
    """
    Hisob-faktura o'chirilmaydi va oddiy PATCH bilan o'zgartirilmaydi (§14.7).
    Barcha o'zgarishlar maxsus action'lar orqali, audit bilan bo'ladi.
    """

    queryset = Invoice.objects.select_related("student", "branch").prefetch_related("lines")
    serializer_class = InvoiceSerializer
    permission_classes = [IsAuthenticated]
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["student", "branch", "status", "period_year", "period_month"]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user

        if user.role == UserRole.PARENT:
            return qs.filter(student__parent__user=user, status__in=PARENT_VISIBLE_STATUSES)
        if user.has_full_access:
            from apps.common.tenancy import scope_to_tenant
            return scope_to_tenant(qs, user)
        if user.branch_id:
            return qs.filter(branch_id=user.branch_id)
        return qs.none()

    def _assert_finance(self):
        if self.request.user.role not in FINANCE_ROLES:
            raise PermissionDenied("Bu amal uchun moliyaviy ruxsat kerak.")

    @staticmethod
    def _fresh(invoice: Invoice) -> Invoice:
        """Satrlar prefetch keshda eskirgan bo'lishi mumkin — qaytadan o'qiymiz."""
        return Invoice.objects.select_related("student", "branch").prefetch_related("lines").get(pk=invoice.pk)

    @action(detail=False, methods=["get"])
    def aging(self, request):
        """§14.4 Qarzdorlik — bola bo'yicha qarz va aging guruhlari."""
        user = request.user
        if user.role not in FINANCE_ROLES:
            raise PermissionDenied("Qarzdorlik hisobotini faqat moliyaviy xodim ko'radi.")

        branch_id = request.query_params.get("branch")
        if not user.has_full_access:
            # Filial xodimi faqat o'z filialini ko'radi
            branch_id = user.branch_id
        elif branch_id:
            branch_id = int(branch_id)

        return Response(get_debt_aging(branch_id=branch_id or None))

    @action(detail=False, methods=["post"])
    def generate(self, request):
        """Bitta bolaga yoki butun filialga oylik hisob-faktura yaratadi."""
        self._assert_finance()
        s = GenerateInvoiceSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        data = s.validated_data

        if data.get("student"):
            from apps.students.models import Student

            try:
                student = Student.objects.select_related("branch", "group").get(pk=data["student"])
            except Student.DoesNotExist:
                raise ValidationError("Bola topilmadi.")
            invoice = generate_invoice(student, data["year"], data["month"], user=request.user)
            return Response(InvoiceSerializer(invoice).data, status=201)

        result = generate_month_invoices(
            data["year"], data["month"], branch_id=data["branch"], user=request.user,
        )
        return Response(result, status=201)

    @action(detail=True, methods=["post"])
    def issue(self, request, pk=None):
        self._assert_finance()
        return Response(InvoiceSerializer(self._fresh(issue_invoice(self.get_object(), request.user))).data)

    @action(detail=True, methods=["post"])
    def send(self, request, pk=None):
        self._assert_finance()
        return Response(InvoiceSerializer(self._fresh(send_invoice(self.get_object(), request.user))).data)

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        self._assert_finance()
        s = CancelInvoiceSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        invoice = cancel_invoice(self.get_object(), request.user, s.validated_data["reason"])
        return Response(InvoiceSerializer(self._fresh(invoice)).data)

    @action(detail=True, methods=["post"])
    def recalculate(self, request, pk=None):
        """§14.1 ta'til / kasallik uchun qayta hisoblash."""
        self._assert_finance()
        s = RecalculateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        invoice = recalculate_for_absence(
            self.get_object(), s.validated_data["absent_days"], s.validated_data["reason"], request.user,
        )
        return Response(InvoiceSerializer(self._fresh(invoice)).data)

    @action(detail=True, methods=["post"], url_path="apply-penalty")
    def apply_penalty(self, request, pk=None):
        self._assert_finance()
        invoice = self.get_object()
        result = apply_late_penalty(invoice, request.user)
        if result is None:
            raise ValidationError(
                "Jarima qo'llanmadi: muddati o'tmagan, jarima foizi yo'q yoki allaqachon qo'llangan."
            )
        return Response(InvoiceSerializer(self._fresh(result)).data)
