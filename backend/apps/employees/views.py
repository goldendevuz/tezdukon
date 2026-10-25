from rest_framework import filters, viewsets
from django_filters.rest_framework import DjangoFilterBackend
from apps.employees.models import Employee
from apps.employees.serializers import EmployeeSerializer
from apps.common.permissions import IsAdmin
from apps.users.models import UserRole


class EmployeeViewSet(viewsets.ModelViewSet):
    queryset = Employee.objects.select_related("user", "branch").order_by("user__last_name")
    serializer_class = EmployeeSerializer
    permission_classes = [IsAdmin]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ["branch", "status", "salary_type"]
    search_fields = ["user__first_name", "user__last_name", "user__phone", "position"]

    def get_queryset(self):
        from apps.common.tenancy import scope_to_tenant

        qs = super().get_queryset()
        user = self.request.user
        if user.role == UserRole.BRANCH_ADMIN:
            qs = qs.filter(branch=user.branch)
        role = self.request.query_params.get("role")
        if role:
            qs = qs.filter(user__role=role)
        # §2.2 Tashkilot doirasi (owner/super_admin uchun ham)
        return scope_to_tenant(qs, user)