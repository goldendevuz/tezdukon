"""Parent serializers."""

from rest_framework import serializers
from apps.parents.models import Parent


class ParentSerializer(serializers.ModelSerializer):
    children_count = serializers.SerializerMethodField()

    class Meta:
        model = Parent
        fields = [
            "id",
            "full_name",
            "phone",
            "secondary_phone",
            "address",
            "telegram_chat_id",
            "telegram_username",
            "has_telegram",
            "notify_attendance",
            "notify_payment",
            "notify_debt",
            "telegram_enabled",
            "is_active",
            "children_count",
            "created_at",
        ]
        read_only_fields = ["telegram_chat_id", "telegram_username", "created_at"]

    def get_children_count(self, obj):
        return obj.children.filter(status="ACTIVE").count()
