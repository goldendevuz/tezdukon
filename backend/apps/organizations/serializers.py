from rest_framework import serializers

from apps.organizations.models import Organization


class OrganizationSerializer(serializers.ModelSerializer):
    plan_display = serializers.CharField(source="get_plan_display", read_only=True)
    usage = serializers.SerializerMethodField()

    class Meta:
        model = Organization
        fields = [
            "id", "name", "slug", "plan", "plan_display", "is_active",
            "owner_phone", "contact_email", "max_branches", "max_students",
            "max_file_mb", "usage", "created_at",
        ]
        read_only_fields = ["slug", "created_at"]

    def get_usage(self, obj):
        from apps.organizations.services import get_usage

        return get_usage(obj)


class OnboardSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=200)
    plan = serializers.ChoiceField(
        choices=["FREE", "STARTER", "PRO", "ENTERPRISE"], default="STARTER",
    )
    contact_email = serializers.EmailField(required=False, allow_blank=True)

    owner_phone = serializers.CharField(max_length=20)
    owner_first_name = serializers.CharField(max_length=100)
    owner_last_name = serializers.CharField(max_length=100)
    owner_password = serializers.CharField(min_length=8, write_only=True)

    first_branch_name = serializers.CharField(max_length=200)
    first_branch_address = serializers.CharField(required=False, allow_blank=True)
