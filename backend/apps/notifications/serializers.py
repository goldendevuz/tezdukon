"""Notification serializers."""

from rest_framework import serializers
from apps.notifications.models import Notification


class NotificationSerializer(serializers.ModelSerializer):
    is_read = serializers.ReadOnlyField()
    type_display = serializers.CharField(source="get_notification_type_display", read_only=True)
    priority_display = serializers.CharField(source="get_priority_display", read_only=True)

    class Meta:
        model = Notification
        fields = [
            "id",
            "title",
            "message",
            "channel",
            "notification_type",
            "type_display",
            "priority",
            "priority_display",
            "status",
            "is_read",
            "read_at",
            "created_at",
        ]
