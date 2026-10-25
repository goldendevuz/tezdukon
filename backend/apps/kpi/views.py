from rest_framework import filters, viewsets
from django_filters.rest_framework import DjangoFilterBackend
from apps.kpi.models import KPIRecord
from apps.kpi.serializers import KPISerializer
from apps.common.permissions import CanViewKPI


class KPIViewSet(viewsets.ModelViewSet):
    queryset = KPIRecord.objects.select_related("employee__user").order_by("-period_year", "-period_month")
    serializer_class = KPISerializer
    permission_classes = [CanViewKPI]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ["period_year", "period_month", "metric_code"]
    search_fields = ["employee__user__first_name", "employee__user__last_name", "metric_name"]