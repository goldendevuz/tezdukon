from rest_framework import serializers
from apps.expenses.models import Expense


class ExpenseSerializer(serializers.ModelSerializer):
    branch_name = serializers.SerializerMethodField()
    category_display = serializers.CharField(source="get_category_display", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    created_by_name = serializers.SerializerMethodField()

    class Meta:
        model = Expense
        fields = [
            "id", "branch", "branch_name", "category", "category_display",
            "amount", "date", "description", "status", "status_display",
            "vendor", "created_by", "created_by_name", "created_at",
        ]
        read_only_fields = ["created_by", "created_at"]

    def get_branch_name(self, obj):
        return obj.branch.name if obj.branch else None

    def get_created_by_name(self, obj):
        return obj.created_by.full_name if obj.created_by else None

    def create(self, validated_data):
        validated_data["created_by"] = self.context["request"].user
        return super().create(validated_data)