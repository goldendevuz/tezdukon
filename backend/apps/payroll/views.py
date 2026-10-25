from django.utils import timezone
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from apps.common.permissions import CanViewPayroll
from apps.common.tenancy import scope_to_tenant
from apps.payroll.models import Salary, SalaryAdvance, StaffAttendance
from apps.payroll.serializers import (
    CalculateSerializer,
    SalaryAdvanceSerializer,
    SalarySerializer,
    StaffAttendanceSerializer,
)
from apps.payroll.services import (
    approve_salary,
    build_payslip,
    calculate_salary,
    pay_salary,
)
from apps.users.models import UserRole

HR_ROLES = (UserRole.OWNER, UserRole.SUPER_ADMIN, UserRole.BRANCH_ADMIN, UserRole.HR_MANAGER)


class SalaryViewSet(viewsets.ModelViewSet):
    queryset = Salary.objects.select_related("employee__user", "branch").order_by("-period_year", "-period_month")
    serializer_class = SalarySerializer
    permission_classes = [CanViewPayroll]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ["branch", "status", "period_year", "period_month", "employee"]
    search_fields = ["employee__user__first_name", "employee__user__last_name"]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if user.role == UserRole.BRANCH_ADMIN:
            qs = qs.filter(branch=user.branch)
        return scope_to_tenant(qs, user)

    def _assert_hr(self):
        if self.request.user.role not in HR_ROLES:
            raise PermissionDenied("Bu amal uchun HR ruxsati kerak.")

    @action(detail=False, methods=["post"])
    def calculate(self, request):
        """§14.6 Xodim maoshini hisoblaydi (davomat/avans/soliq bilan)."""
        self._assert_hr()
        s = CalculateSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        from apps.employees.models import Employee

        try:
            emp = Employee.objects.select_related("user", "branch").get(pk=s.validated_data["employee"])
        except Employee.DoesNotExist:
            raise ValidationError("Xodim topilmadi.")
        salary = calculate_salary(emp, s.validated_data["month"], s.validated_data["year"], request.user)
        return Response(SalarySerializer(salary).data, status=201)

    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        self._assert_hr()
        try:
            salary = approve_salary(self.get_object(), request.user)
        except ValueError as e:
            raise ValidationError(str(e))
        return Response(SalarySerializer(salary).data)

    @action(detail=True, methods=["post"])
    def pay(self, request, pk=None):
        self._assert_hr()
        try:
            salary = pay_salary(self.get_object(), request.user)
        except ValueError as e:
            raise ValidationError(str(e))
        return Response(SalarySerializer(salary).data)

    @action(detail=True, methods=["get"])
    def payslip(self, request, pk=None):
        """§14.6 Payslip — to'liq tafsilot."""
        return Response(build_payslip(self.get_object()))


class StaffAttendanceViewSet(viewsets.ModelViewSet):
    queryset = StaffAttendance.objects.select_related("employee__user", "branch").order_by("-work_date")
    serializer_class = StaffAttendanceSerializer
    permission_classes = [CanViewPayroll]
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["employee", "branch", "work_date", "status"]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if user.role == UserRole.BRANCH_ADMIN:
            qs = qs.filter(branch=user.branch)
        return scope_to_tenant(qs, user)

    def perform_create(self, serializer):
        emp = serializer.validated_data["employee"]
        serializer.save(branch=emp.branch, marked_by=self.request.user)

    def perform_update(self, serializer):
        serializer.save(marked_by=self.request.user)

    @action(detail=False, methods=["get"])
    def summary(self, request):
        """Xodimning oylik davomat xulosasi."""
        emp_id = request.query_params.get("employee")
        month = int(request.query_params.get("month", timezone.localdate().month))
        year = int(request.query_params.get("year", timezone.localdate().year))
        if not emp_id:
            raise ValidationError("employee parametri kerak.")

        from django.db.models import Count, Sum

        from apps.payroll.models import WORKED_STATUSES

        qs = self.get_queryset().filter(employee_id=emp_id, work_date__year=year, work_date__month=month)
        by_status = dict(qs.values_list("status").annotate(n=Count("id")))
        worked = qs.filter(status__in=WORKED_STATUSES)
        return Response({
            "employee": int(emp_id),
            "period": f"{month:02d}.{year}",
            "worked_days": worked.count(),
            "worked_hours": float(worked.aggregate(t=Sum("hours_worked"))["t"] or 0),
            "by_status": by_status,
        })


class SalaryAdvanceViewSet(viewsets.ModelViewSet):
    queryset = SalaryAdvance.objects.select_related("employee__user").order_by("-given_date")
    serializer_class = SalaryAdvanceSerializer
    permission_classes = [CanViewPayroll]
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["employee", "status", "period_year", "period_month"]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if user.role == UserRole.BRANCH_ADMIN:
            qs = qs.filter(employee__branch=user.branch)
        return scope_to_tenant(qs, user, branch_path="employee__branch")

    def perform_create(self, serializer):
        if self.request.user.role not in HR_ROLES:
            raise PermissionDenied("Avans berish uchun HR ruxsati kerak.")
        serializer.save(given_by=self.request.user)


from apps.payroll.models import SalaryScheme
from apps.payroll.serializers import SalarySchemeSerializer


class SalarySchemeViewSet(viewsets.ModelViewSet):
    """§14.6 (B/C) Maosh sxemalari — nomlangan, qayta ishlatiladigan komponent to'plamlari."""
    queryset = SalaryScheme.objects.prefetch_related("components", "employees").order_by("name")
    serializer_class = SalarySchemeSerializer
    permission_classes = [CanViewPayroll]

    def get_queryset(self):
        qs = super().get_queryset()
        return scope_to_tenant(qs, self.request.user, org_path="organization")

    def _assert_hr(self):
        if self.request.user.role not in HR_ROLES:
            raise PermissionDenied("Sxemani faqat HR o'zgartiradi.")

    def perform_create(self, serializer):
        self._assert_hr()
        serializer.save(organization_id=getattr(self.request.user, "organization_id", None))

    def perform_update(self, serializer):
        self._assert_hr()
        serializer.save()

    def perform_destroy(self, instance):
        self._assert_hr()
        instance.delete()
