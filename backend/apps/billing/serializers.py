from rest_framework import serializers

from apps.billing.models import (
    ExtraService,
    Invoice,
    InvoiceLine,
    StudentService,
    StudentTariff,
    Tariff,
)


class TariffSerializer(serializers.ModelSerializer):
    branch_name = serializers.CharField(source="branch.name", read_only=True)
    period_display = serializers.CharField(source="get_period_display", read_only=True)

    class Meta:
        model = Tariff
        fields = "__all__"
        read_only_fields = ("created_at",)

    def validate(self, attrs):
        start = attrs.get("effective_from", getattr(self.instance, "effective_from", None))
        end = attrs.get("effective_to", getattr(self.instance, "effective_to", None))
        if start and end and end < start:
            raise serializers.ValidationError(
                {"effective_to": "Tugash sanasi boshlanish sanasidan oldin bo'lishi mumkin emas."}
            )
        return attrs


class ExtraServiceSerializer(serializers.ModelSerializer):
    branch_name = serializers.CharField(source="branch.name", read_only=True)
    period_display = serializers.CharField(source="get_period_display", read_only=True)

    class Meta:
        model = ExtraService
        fields = "__all__"


class StudentTariffSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source="student.full_name", read_only=True)
    tariff_name = serializers.CharField(source="tariff.name", read_only=True)
    tariff_price = serializers.DecimalField(
        source="tariff.price", max_digits=14, decimal_places=2, read_only=True,
    )

    class Meta:
        model = StudentTariff
        fields = "__all__"
        read_only_fields = ("created_at",)

    def validate(self, attrs):
        start = attrs.get("started_on", getattr(self.instance, "started_on", None))
        end = attrs.get("ended_on", getattr(self.instance, "ended_on", None))
        if start and end and end < start:
            raise serializers.ValidationError({"ended_on": "Tugash sanasi noto'g'ri."})
        return attrs


class StudentServiceSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source="student.full_name", read_only=True)
    service_name = serializers.CharField(source="service.name", read_only=True)
    service_price = serializers.DecimalField(
        source="service.price", max_digits=14, decimal_places=2, read_only=True,
    )

    class Meta:
        model = StudentService
        fields = "__all__"


class InvoiceLineSerializer(serializers.ModelSerializer):
    kind_display = serializers.CharField(source="get_kind_display", read_only=True)

    class Meta:
        model = InvoiceLine
        fields = ("id", "kind", "kind_display", "description", "quantity", "unit_price", "amount")


class InvoiceSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source="student.full_name", read_only=True)
    branch_name = serializers.CharField(source="branch.name", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    lines = InvoiceLineSerializer(many=True, read_only=True)
    balance = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    overpayment = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    is_overdue = serializers.BooleanField(read_only=True)

    class Meta:
        model = Invoice
        fields = "__all__"
        read_only_fields = (
            "number", "status", "subtotal", "discount_total", "penalty_total",
            "total", "paid_amount", "sent_at", "paid_at", "cancel_reason",
            "created_by", "created_at", "updated_at",
        )


class GenerateInvoiceSerializer(serializers.Serializer):
    student = serializers.IntegerField(required=False)
    branch = serializers.IntegerField(required=False)
    year = serializers.IntegerField(min_value=2020, max_value=2100)
    month = serializers.IntegerField(min_value=1, max_value=12)

    def validate(self, attrs):
        if not attrs.get("student") and not attrs.get("branch"):
            raise serializers.ValidationError(
                "student yoki branch parametrlaridan biri ko'rsatilishi kerak."
            )
        return attrs


class CancelInvoiceSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=500)


class RecalculateSerializer(serializers.Serializer):
    absent_days = serializers.IntegerField(min_value=1, max_value=31)
    reason = serializers.CharField(max_length=200)
