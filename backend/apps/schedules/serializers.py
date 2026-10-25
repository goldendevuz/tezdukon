from rest_framework import serializers
from apps.schedules.models import LessonInstance


class LessonInstanceSerializer(serializers.ModelSerializer):
    group_name = serializers.CharField(source="group.name", read_only=True)
    teacher_name = serializers.SerializerMethodField()
    branch_name = serializers.CharField(source="branch.name", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    course_name = serializers.CharField(source="group.course.name", read_only=True, default=None)

    class Meta:
        model = LessonInstance
        fields = [
            "id", "group", "group_name", "course_name",
            "teacher", "teacher_name", "substitute_teacher",
            "branch", "branch_name",
            "room", "lesson_date", "start_time", "end_time",
            "status", "status_display",
            "cancel_reason", "topic", "homework", "notes",
            "created_at", "updated_at",
        ]
        read_only_fields = ["created_at", "updated_at"]

    def get_teacher_name(self, obj):
        if obj.teacher:
            return obj.teacher.full_name
        return None