"""Student serializers."""

from rest_framework import serializers
from apps.students.models import Student


class StudentListSerializer(serializers.ModelSerializer):
    full_name = serializers.ReadOnlyField()
    group_name = serializers.CharField(source="group.name", read_only=True)
    branch_name = serializers.CharField(source="branch.name", read_only=True)
    parent_name = serializers.CharField(source="parent.full_name", read_only=True)
    parent_phone = serializers.CharField(source="parent.phone", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    debt_status = serializers.SerializerMethodField()

    class Meta:
        model = Student
        fields = [
            "id", "first_name", "last_name", "middle_name", "full_name",
            "phone", "gender", "birth_date",
            "group", "group_name",
            "branch", "branch_name",
            "parent", "parent_name", "parent_phone",
            "status", "status_display",
            "enrollment_date", "left_date",
            "discount_percent", "scholarship_amount",
            "source", "debt_status",
            "created_at",
        ]

    def get_debt_status(self, obj) -> str:
        """Ustun ko'rinishi uchun: "debtor" | "creditor" | "clean".
        Balanslar view kontekstidan olinadi (list uchun bir marta hisoblanadi)."""
        balances = self.context.get("balances")
        if not balances:
            return "clean"
        bal = balances.get(obj.id)
        if bal is None:
            return "clean"
        if bal > 0:
            return "debtor"
        if bal < 0:
            return "creditor"
        return "clean"


class StudentDetailSerializer(StudentListSerializer):
    class Meta(StudentListSerializer.Meta):
        # middle_name / birth_date / gender allaqachon list serializerda bor
        fields = StudentListSerializer.Meta.fields + ["comment", "avatar"]
