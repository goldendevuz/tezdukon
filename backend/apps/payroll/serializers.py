from rest_framework import serializers

from apps.payroll.models import Salary, SalaryAdvance, StaffAttendance


class SalarySerializer(serializers.ModelSerializer):
    employee_name = serializers.SerializerMethodField()
    branch_name = serializers.SerializerMethodField()
    status_display = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = Salary
        fields = [
            "id", "employee", "employee_name", "branch", "branch_name",
            "period_month", "period_year",
            "base_amount", "lesson_bonus", "kpi_bonus", "other_bonus", "penalty",
            "advance_deduction", "tax_amount", "final_amount",
            "status", "status_display", "calculation_details", "comment",
            "paid_at", "created_at",
        ]
        read_only_fields = [
            "base_amount", "lesson_bonus", "kpi_bonus", "penalty",
            "advance_deduction", "tax_amount", "final_amount",
            "calculation_details", "paid_at", "created_at",
        ]

    def get_employee_name(self, obj):
        return obj.employee.user.full_name

    def get_branch_name(self, obj):
        return obj.branch.name if obj.branch else None


class StaffAttendanceSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source="employee.user.full_name", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    is_worked = serializers.BooleanField(read_only=True)

    class Meta:
        model = StaffAttendance
        fields = [
            "id", "employee", "employee_name", "branch", "work_date", "status",
            "status_display", "check_in", "check_out", "hours_worked", "is_worked",
            "note", "created_at",
        ]
        read_only_fields = ["branch", "created_at"]


class SalaryAdvanceSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source="employee.user.full_name", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = SalaryAdvance
        fields = [
            "id", "employee", "employee_name", "amount", "period_month", "period_year",
            "given_date", "reason", "status", "status_display", "created_at",
        ]
        read_only_fields = ["status", "created_at"]


class CalculateSerializer(serializers.Serializer):
    employee = serializers.IntegerField()
    month = serializers.IntegerField(min_value=1, max_value=12)
    year = serializers.IntegerField(min_value=2020, max_value=2100)


from apps.payroll.models import ComponentKind, SalaryScheme, SchemeComponent


class SchemeComponentSerializer(serializers.ModelSerializer):
    kind_display = serializers.CharField(source="get_kind_display", read_only=True)

    class Meta:
        model = SchemeComponent
        fields = ["id", "kind", "kind_display", "rate", "label"]


class SalarySchemeSerializer(serializers.ModelSerializer):
    components = SchemeComponentSerializer(many=True)
    employee_count = serializers.SerializerMethodField()

    class Meta:
        model = SalaryScheme
        fields = ["id", "name", "description", "is_active", "components", "employee_count", "created_at"]
        read_only_fields = ["created_at"]

    def get_employee_count(self, obj):
        return obj.employees.count()

    def create(self, validated_data):
        comps = validated_data.pop("components", [])
        scheme = SalaryScheme.objects.create(**validated_data)
        for c in comps:
            SchemeComponent.objects.create(scheme=scheme, **c)
        return scheme

    def update(self, instance, validated_data):
        comps = validated_data.pop("components", None)
        for k, v in validated_data.items():
            setattr(instance, k, v)
        instance.save()
        if comps is not None:
            instance.components.all().delete()
            for c in comps:
                SchemeComponent.objects.create(scheme=instance, **c)
        return instance
