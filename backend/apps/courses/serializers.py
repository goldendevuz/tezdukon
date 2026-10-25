from rest_framework import serializers
from apps.courses.models import Course


class CourseSerializer(serializers.ModelSerializer):
    format_display = serializers.CharField(source="get_format_display", read_only=True)

    class Meta:
        model = Course
        fields = [
            "id", "name", "description", "default_monthly_fee", "duration_months",
            "format", "format_display", "is_active", "created_at",
        ]
        read_only_fields = ["created_at"]