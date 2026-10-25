from rest_framework import serializers
from apps.groups.models import Group, GroupSchedule


class GroupScheduleSerializer(serializers.ModelSerializer):
    weekday_display = serializers.CharField(source="get_weekday_display", read_only=True)
    room_name = serializers.CharField(source="room_ref.name", read_only=True)

    class Meta:
        model = GroupSchedule
        fields = [
            "id", "group", "weekday", "weekday_display", "start_time", "end_time",
            "room", "room_ref", "room_name", "effective_from", "effective_to",
        ]
        extra_kwargs = {"group": {"required": False}}


class GroupSerializer(serializers.ModelSerializer):
    teacher_name = serializers.SerializerMethodField()
    branch_name = serializers.SerializerMethodField()
    course_name = serializers.SerializerMethodField()
    schedules = GroupScheduleSerializer(many=True, read_only=True)
    student_count = serializers.SerializerMethodField()

    class Meta:
        model = Group
        fields = [
            "id", "name", "branch", "branch_name", "course", "course_name",
            "teacher", "teacher_name", "assistant_teacher",
            "monthly_fee", "capacity", "student_count",
            "start_date", "end_date", "room", "status", "notes",
            "schedules", "created_at",
        ]
        read_only_fields = ["created_at"]

    def get_teacher_name(self, obj):
        return obj.teacher.full_name if obj.teacher else None

    def get_branch_name(self, obj):
        return obj.branch.name if obj.branch else None

    def get_course_name(self, obj):
        return obj.course.name if obj.course else None

    def get_student_count(self, obj):
        return obj.students.filter(status="ACTIVE").count()