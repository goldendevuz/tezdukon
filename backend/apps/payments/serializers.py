"""Payment serializers."""

from rest_framework import serializers

from apps.payments.models import Payment, PaymentMethod


class PaymentSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source="student.full_name", read_only=True)
    branch_name = serializers.CharField(source="branch.name", read_only=True)
    group_name = serializers.CharField(source="group.name", read_only=True)
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True)
    method_display = serializers.CharField(source="get_method_display", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = Payment
        fields = [
            "id",
            "student",
            "student_name",
            "branch",
            "branch_name",
            "group",
            "group_name",
            "amount",
            "payment_month",
            "payment_year",
            "payment_date",
            "method",
            "method_display",
            "status",
            "status_display",
            "receipt_number",
            "comment",
            "created_by",
            "created_by_name",
            "created_at",
        ]
        read_only_fields = [
            "receipt_number",
            "created_by",
            "confirmed_by",
            "canceled_by",
            "created_at",
        ]


class PaymentCreateSerializer(serializers.Serializer):
    student_id = serializers.IntegerField()
    amount = serializers.DecimalField(max_digits=14, decimal_places=2, min_value=0)
    payment_month = serializers.IntegerField(min_value=1, max_value=12)
    payment_year = serializers.IntegerField(min_value=2020, max_value=2100)
    method = serializers.ChoiceField(choices=PaymentMethod.choices)
    payment_date = serializers.DateField(required=False)
    comment = serializers.CharField(required=False, allow_blank=True)
