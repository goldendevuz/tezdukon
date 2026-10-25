"""Kunlik jurnal serializerlari."""

from rest_framework import serializers

from apps.daily_reports.models import DailyReport


class DailyReportSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source="student.full_name", read_only=True)
    group_name = serializers.CharField(source="group.name", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    mood_display = serializers.CharField(source="get_mood_display", read_only=True)
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True)
    sleep_minutes = serializers.IntegerField(read_only=True)

    class Meta:
        model = DailyReport
        fields = [
            "id", "student", "student_name", "group", "group_name", "branch",
            "report_date", "status", "status_display",
            # Holat
            "mood", "mood_display", "activity_level", "general_comment",
            # Ovqat
            "breakfast", "lunch", "snack", "water_glasses", "meal_note",
            # Uyqu
            "sleep_start", "sleep_end", "sleep_quality", "sleep_minutes",
            # Faoliyat
            "activities", "learned_topic", "achievement",
            # Gigiyena
            "toilet_count", "clothes_changed", "hygiene_note",
            # Sog'liq
            "temperature", "medication_given", "symptoms", "nurse_note",
            # Media
            "photo_urls", "recommendation",
            # Ota-ona
            "parent_comment", "parent_commented_at",
            # Metadata
            "created_by", "created_by_name", "sent_at", "viewed_at",
            "created_at", "updated_at",
        ]
        read_only_fields = [
            "status", "created_by", "sent_at", "viewed_at",
            "parent_comment", "parent_commented_at", "created_at", "updated_at",
        ]

    def validate_activity_level(self, v):
        if v is not None and not (1 <= v <= 5):
            raise serializers.ValidationError("Faollik darajasi 1 dan 5 gacha bo'lishi kerak.")
        return v

    def validate_temperature(self, v):
        if v is not None and not (30 <= v <= 45):
            raise serializers.ValidationError("Harorat 30–45 °C oralig'ida bo'lishi kerak.")
        return v

    def validate(self, attrs):
        start = attrs.get("sleep_start")
        end = attrs.get("sleep_end")
        if start and end and end <= start:
            raise serializers.ValidationError(
                {"sleep_end": "Uyqu tugash vaqti boshlanish vaqtidan keyin bo'lishi kerak."}
            )
        return attrs


class ParentCommentSerializer(serializers.Serializer):
    """Ota-ona izohi (§7.4 — Ota-ona izoh qoldirdi)."""

    comment = serializers.CharField(max_length=2000)
