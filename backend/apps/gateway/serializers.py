from rest_framework import serializers

from apps.gateway.models import GatewayProvider, PaymentTransaction


class PaymentTransactionSerializer(serializers.ModelSerializer):
    provider_display = serializers.CharField(source="get_provider_display", read_only=True)
    state_display = serializers.CharField(source="get_state_display", read_only=True)
    student_name = serializers.CharField(source="student.full_name", read_only=True)
    invoice_number = serializers.CharField(source="invoice.number", read_only=True)
    refundable_amount = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)

    class Meta:
        model = PaymentTransaction
        fields = (
            "id", "provider", "provider_display", "invoice", "invoice_number",
            "student", "student_name", "amount", "commission", "refunded_amount",
            "refundable_amount", "state", "state_display", "order_id",
            "provider_transaction_id", "pay_url", "payment", "paid_at", "created_at",
        )
        read_only_fields = fields


class CreateTransactionSerializer(serializers.Serializer):
    invoice = serializers.IntegerField()
    provider = serializers.ChoiceField(choices=GatewayProvider.choices)


class RefundSerializer(serializers.Serializer):
    amount = serializers.DecimalField(max_digits=14, decimal_places=2)
    reason = serializers.CharField(max_length=500)


class SimulateSerializer(serializers.Serializer):
    event = serializers.ChoiceField(
        choices=["paid", "canceled", "failed"], default="paid",
    )
