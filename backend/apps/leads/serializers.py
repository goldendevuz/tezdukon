from rest_framework import serializers

from apps.leads.models import Lead, LeadStatusHistory


class LeadStatusHistorySerializer(serializers.ModelSerializer):
    changed_by_name = serializers.CharField(source="changed_by.full_name", read_only=True)
    old_status_display = serializers.SerializerMethodField()
    new_status_display = serializers.SerializerMethodField()

    class Meta:
        model = LeadStatusHistory
        fields = [
            "id", "old_status", "old_status_display", "new_status", "new_status_display",
            "changed_by_name", "comment", "created_at",
        ]

    def _label(self, value):
        from apps.leads.models import LeadStatus

        return dict(LeadStatus.choices).get(value, value)

    def get_old_status_display(self, obj):
        return self._label(obj.old_status) if obj.old_status else ""

    def get_new_status_display(self, obj):
        return self._label(obj.new_status)


class LeadSerializer(serializers.ModelSerializer):
    full_name = serializers.SerializerMethodField()
    branch_name = serializers.SerializerMethodField()
    course_name = serializers.SerializerMethodField()
    group_name = serializers.CharField(source="interested_group.name", read_only=True)
    assigned_to_name = serializers.SerializerMethodField()
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    source_display = serializers.CharField(source="get_source_display", read_only=True)
    converted_student_name = serializers.CharField(source="converted_student.full_name", read_only=True)

    class Meta:
        model = Lead
        fields = [
            "id", "first_name", "last_name", "full_name", "phone", "parent_name",
            "child_name", "branch", "branch_name", "interested_course", "course_name",
            "interested_group", "group_name", "expected_start_date",
            "source", "source_display", "status", "status_display",
            "assigned_to", "assigned_to_name",
            "follow_up_date", "trial_date", "comment", "lost_reason",
            "converted_at", "converted_student", "converted_student_name", "created_at",
        ]
        read_only_fields = [
            "status", "lost_reason", "converted_at", "converted_student", "created_at",
        ]

    def get_full_name(self, obj):
        return f"{obj.first_name} {obj.last_name}".strip()

    def get_branch_name(self, obj):
        return obj.branch.name if obj.branch else None

    def get_course_name(self, obj):
        return obj.interested_course.name if obj.interested_course else None

    def get_assigned_to_name(self, obj):
        return obj.assigned_to.full_name if obj.assigned_to else None


class ChangeStatusSerializer(serializers.Serializer):
    status = serializers.CharField()
    comment = serializers.CharField(required=False, allow_blank=True)
    lost_reason = serializers.CharField(required=False, allow_blank=True)


class ConvertLeadSerializer(serializers.Serializer):
    group_id = serializers.IntegerField(required=False)
    child_first_name = serializers.CharField(required=False, allow_blank=True)
    child_last_name = serializers.CharField(required=False, allow_blank=True)
    birth_date = serializers.DateField(required=False, allow_null=True)
    create_invoice = serializers.BooleanField(default=True)
    create_account = serializers.BooleanField(default=False)
