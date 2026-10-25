from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common.permissions import IsAdmin
from apps.leads.models import Lead
from apps.leads.serializers import (
    ChangeStatusSerializer,
    ConvertLeadSerializer,
    LeadSerializer,
    LeadStatusHistorySerializer,
)
from apps.leads.services import change_status, convert_lead, get_funnel_stats
from apps.users.models import UserRole


class LeadViewSet(viewsets.ModelViewSet):
    queryset = Lead.objects.select_related(
        "branch", "interested_course", "interested_group", "assigned_to", "converted_student"
    ).order_by("-created_at")
    serializer_class = LeadSerializer
    permission_classes = [IsAdmin]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ["branch", "status", "source", "assigned_to"]
    search_fields = ["first_name", "last_name", "phone", "parent_name", "child_name"]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if user.role == UserRole.BRANCH_ADMIN:
            return qs.filter(branch=user.branch)
        from apps.common.tenancy import scope_to_tenant
        return scope_to_tenant(qs, user)

    @action(detail=True, methods=["post"], url_path="change-status")
    def change_status(self, request, pk=None):
        """§13.1–13.2 Bosqichni o'zgartiradi (tarixga yoziladi)."""
        s = ChangeStatusSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        lead = change_status(
            self.get_object(), s.validated_data["status"], request.user,
            comment=s.validated_data.get("comment", ""),
            lost_reason=s.validated_data.get("lost_reason", ""),
        )
        return Response(LeadSerializer(lead).data)

    @action(detail=True, methods=["post"])
    def convert(self, request, pk=None):
        """§13.4 Qabul qilish avtomatizatsiyasi."""
        s = ConvertLeadSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        result = convert_lead(self.get_object(), request.user, **s.validated_data)
        return Response(result, status=201)

    @action(detail=True, methods=["get"])
    def history(self, request, pk=None):
        """§13.3 Statuslar tarixi."""
        lead = self.get_object()
        history = lead.status_history.select_related("changed_by")
        return Response(LeadStatusHistorySerializer(history, many=True).data)

    @action(detail=False, methods=["get"])
    def funnel(self, request):
        """§13 Voronka statistikasi."""
        user = request.user
        branch_id = request.query_params.get("branch")
        if user.role == UserRole.BRANCH_ADMIN:
            branch_id = user.branch_id
        elif branch_id:
            branch_id = int(branch_id)
        days = int(request.query_params.get("days", 90))
        return Response(get_funnel_stats(branch_id=branch_id or None, days=days))
