from rest_framework import filters, viewsets
from django_filters.rest_framework import DjangoFilterBackend
from apps.expenses.models import Expense
from apps.expenses.serializers import ExpenseSerializer
from apps.common.permissions import CanManageExpense
from apps.users.models import UserRole


class ExpenseViewSet(viewsets.ModelViewSet):
    queryset = Expense.objects.select_related("branch", "created_by").order_by("-date")
    serializer_class = ExpenseSerializer
    permission_classes = [CanManageExpense]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ["branch", "category", "status"]
    search_fields = ["description", "vendor"]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if user.role == UserRole.BRANCH_ADMIN:
            return qs.filter(branch=user.branch)
        return qs

    def has_delete_permission(self, request, obj=None):
        return False