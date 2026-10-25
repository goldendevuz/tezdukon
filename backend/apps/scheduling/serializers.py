from rest_framework import serializers

from apps.scheduling.models import Room


class RoomSerializer(serializers.ModelSerializer):
    branch_name = serializers.CharField(source="branch.name", read_only=True)

    class Meta:
        model = Room
        fields = ["id", "branch", "branch_name", "name", "capacity", "floor", "is_active", "note", "created_at"]
        read_only_fields = ["created_at"]


class CheckConflictSerializer(serializers.Serializer):
    branch = serializers.IntegerField()
    weekday = serializers.IntegerField(min_value=1, max_value=7)
    start_time = serializers.TimeField()
    end_time = serializers.TimeField()
    room = serializers.IntegerField(required=False, allow_null=True)
    teacher = serializers.IntegerField(required=False, allow_null=True)
    exclude_group = serializers.IntegerField(required=False, allow_null=True)

    def validate(self, attrs):
        if attrs["start_time"] >= attrs["end_time"]:
            raise serializers.ValidationError("Boshlanish vaqti tugash vaqtidan oldin bo'lishi kerak.")
        return attrs


class SuggestSerializer(serializers.Serializer):
    branch = serializers.IntegerField()
    weekday = serializers.IntegerField(min_value=1, max_value=7)
    duration_minutes = serializers.IntegerField(default=60, min_value=15, max_value=480)
    room = serializers.IntegerField(required=False, allow_null=True)
    teacher = serializers.IntegerField(required=False, allow_null=True)
    exclude_group = serializers.IntegerField(required=False, allow_null=True)
