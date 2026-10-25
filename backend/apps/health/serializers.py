from rest_framework import serializers

from apps.health.models import (
    HealthProfile,
    MedicationAdministration,
    MedicationOrder,
    Vaccination,
)


class HealthProfileSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source="student.full_name", read_only=True)
    blood_group_display = serializers.CharField(source="get_blood_group_display", read_only=True)
    allergy_list = serializers.ListField(read_only=True)
    certificate_is_expired = serializers.BooleanField(read_only=True)

    class Meta:
        model = HealthProfile
        fields = "__all__"
        read_only_fields = ("updated_by", "created_at", "updated_at")

    def validate(self, attrs):
        has_cert = attrs.get(
            "has_medical_certificate",
            getattr(self.instance, "has_medical_certificate", False),
        )
        valid_until = attrs.get(
            "certificate_valid_until",
            getattr(self.instance, "certificate_valid_until", None),
        )
        if has_cert and not valid_until:
            raise serializers.ValidationError(
                {"certificate_valid_until": "Ma'lumotnoma mavjud bo'lsa, muddati ko'rsatilishi shart."}
            )
        return attrs


class VaccinationSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source="student.full_name", read_only=True)

    class Meta:
        model = Vaccination
        fields = "__all__"
        read_only_fields = ("created_by", "created_at")

    def validate(self, attrs):
        given = attrs.get("given_date", getattr(self.instance, "given_date", None))
        nxt = attrs.get("next_due_date", getattr(self.instance, "next_due_date", None))
        if given and nxt and nxt <= given:
            raise serializers.ValidationError(
                {"next_due_date": "Keyingi muddat berilgan sanadan keyin bo'lishi kerak."}
            )
        return attrs


class MedicationAdministrationSerializer(serializers.ModelSerializer):
    given_by_name = serializers.CharField(source="given_by.full_name", read_only=True)

    class Meta:
        model = MedicationAdministration
        fields = ("id", "order", "given_at", "dose_given", "given_by", "given_by_name", "note")
        read_only_fields = ("order", "given_by")


class MedicationOrderSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source="student.full_name", read_only=True)
    responsible_name = serializers.CharField(source="responsible.full_name", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    is_active_today = serializers.BooleanField(read_only=True)
    administrations = MedicationAdministrationSerializer(many=True, read_only=True)

    class Meta:
        model = MedicationOrder
        fields = "__all__"
        read_only_fields = ("status", "cancel_reason", "created_by", "created_at", "updated_at")

    def validate(self, attrs):
        start = attrs.get("start_date", getattr(self.instance, "start_date", None))
        end = attrs.get("end_date", getattr(self.instance, "end_date", None))
        if start and end and end < start:
            raise serializers.ValidationError(
                {"end_date": "Tugash sanasi boshlanish sanasidan oldin bo'lishi mumkin emas."}
            )

        student = attrs.get("student", getattr(self.instance, "student", None))
        name = attrs.get("medication_name", getattr(self.instance, "medication_name", ""))
        if student and name:
            profile = getattr(student, "health_profile", None)
            forbidden = (profile.forbidden_medications if profile else "").lower()
            if forbidden and name.strip().lower() in forbidden:
                raise serializers.ValidationError(
                    {"medication_name": f"'{name}' bu bola uchun taqiqlangan dorilar ro'yxatida."}
                )
        return attrs


class AdministerSerializer(serializers.Serializer):
    dose_given = serializers.CharField(max_length=100)
    given_at = serializers.DateTimeField(required=False)
    note = serializers.CharField(required=False, allow_blank=True)


class CancelSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=500)
