from rest_framework import serializers
from apps.employees.models import Employee


class EmployeeSerializer(serializers.ModelSerializer):
    full_name = serializers.SerializerMethodField()
    phone = serializers.SerializerMethodField()
    role = serializers.SerializerMethodField()
    branch_name = serializers.SerializerMethodField()

    class Meta:
        model = Employee
        fields = [
            "id", "user", "full_name", "phone", "role",
            "branch", "branch_name", "position", "status",
            "salary_type", "base_salary", "per_lesson_rate", "revenue_percent", "hourly_rate",
            "per_child_rate", "kpi_enabled", "tax_percent", "salary_scheme",
            "hire_date", "fire_date", "notes", "created_at",
        ]
        read_only_fields = ["created_at"]

    def get_full_name(self, obj):
        return obj.user.full_name

    def get_phone(self, obj):
        return obj.user.phone

    def get_role(self, obj):
        return obj.user.get_role_display()

    def get_branch_name(self, obj):
        return obj.branch.name if obj.branch else None