from rest_framework import serializers
from apps.branches.models import Branch


class BranchSerializer(serializers.ModelSerializer):
    manager_name = serializers.SerializerMethodField()

    class Meta:
        model = Branch
        fields = [
            "id", "name", "address", "phone", "status", "capacity",
            "rent_amount", "working_hours", "opening_date", "description",
            "manager", "manager_name", "created_at",
        ]
        read_only_fields = ["created_at"]

    def get_manager_name(self, obj):
        return obj.manager.full_name if obj.manager else None