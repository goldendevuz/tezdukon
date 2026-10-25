from rest_framework import serializers

from apps.ai_assistant.models import Conversation, Message, PendingAction


class PendingActionSerializer(serializers.ModelSerializer):
    level_display = serializers.CharField(source="get_level_display", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = PendingAction
        fields = [
            "id", "action_type", "level", "level_display", "description",
            "preview", "status", "status_display", "result_note", "created_at",
        ]
        read_only_fields = fields


class MessageSerializer(serializers.ModelSerializer):
    pending_action = PendingActionSerializer(read_only=True)
    data = serializers.SerializerMethodField()

    class Meta:
        model = Message
        fields = [
            "id", "role", "content", "tool_used", "sources", "period",
            "method_note", "is_estimate", "engine", "pending_action", "data", "created_at",
        ]

    def get_data(self, obj):
        return getattr(obj, "_extra_data", None)


class ConversationSerializer(serializers.ModelSerializer):
    message_count = serializers.SerializerMethodField()

    class Meta:
        model = Conversation
        fields = ["id", "title", "message_count", "created_at", "updated_at"]

    def get_message_count(self, obj):
        return obj.messages.count()


class SendMessageSerializer(serializers.Serializer):
    conversation = serializers.IntegerField(required=False)
    message = serializers.CharField(max_length=2000)
