from rest_framework import serializers
from apps.kpi.models import KPIRecord


class KPISerializer(serializers.ModelSerializer):
    employee_name = serializers.SerializerMethodField()

    class Meta:
        model = KPIRecord
        fields = [
            "id", "employee", "employee_name",
            "period_month", "period_year",
            "metric_code", "metric_name",
            "target_value", "actual_value", "score", "weight", "calculated_amount",
            "is_manual_override", "override_reason", "created_at",
        ]
        read_only_fields = ["created_at"]

    def get_employee_name(self, obj):
        return obj.employee.user.full_name