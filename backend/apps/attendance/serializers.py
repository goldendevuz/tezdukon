"""Attendance serializers."""

from rest_framework import serializers

from apps.attendance.models import Attendance, AttendanceStatus


class AttendanceSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source="student.full_name", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    marked_by_name = serializers.CharField(source="marked_by.full_name", read_only=True)

    class Meta:
        model = Attendance
        fields = [
            "id",
            "student",
            "student_name",
            "group",
            "lesson_date",
            "status",
            "status_display",
            "reason",
            "is_locked",
            "correction_reason",
            "marked_by",
            "marked_by_name",
            "marked_at",
            "updated_by",
            "updated_at",
            "parent_notified",
        ]
        read_only_fields = [
            "marked_by", "marked_at", "updated_by", "updated_at",
            "parent_notified", "is_locked", "correction_reason",
        ]


class AttendanceRecordSerializer(serializers.Serializer):
    student_id = serializers.IntegerField()
    status = serializers.ChoiceField(choices=AttendanceStatus.choices)
    reason = serializers.CharField(required=False, allow_blank=True, default="")


class AdminCorrectionSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=AttendanceStatus.choices)
    reason = serializers.CharField(required=False, allow_blank=True, default="")
    correction_reason = serializers.CharField()


class AttendanceLockSerializer(serializers.Serializer):
    attendance_ids = serializers.ListField(child=serializers.IntegerField(), allow_empty=False)
    locked = serializers.BooleanField()


class BulkAttendanceSerializer(serializers.Serializer):
    group_id = serializers.IntegerField()
    lesson_date = serializers.DateField()
    records = AttendanceRecordSerializer(many=True)

    def validate_records(self, records):
        if not records:
            raise serializers.ValidationError("Kamida bitta yozuv kerak.")
        return records
