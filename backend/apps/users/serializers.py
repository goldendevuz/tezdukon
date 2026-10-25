"""User serializers."""

import re

from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from apps.users.models import User


def _digits(value) -> str:
    """Faqat raqamlarni qoldiradi."""
    return re.sub(r"\D", "", str(value or ""))


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token["role"] = user.role
        token["full_name"] = user.full_name
        token["branch_id"] = user.branch_id
        return token

    def validate(self, attrs):
        # Telefon raqamni moslashuvchan topish:
        # "+998 90 123 45 67", "998901234567", "901234567" — barchasi mos kelsin.
        raw = attrs.get(self.username_field, "")
        if raw and not User.objects.filter(phone=raw).exists():
            d = _digits(raw)
            if len(d) >= 7:
                tail = d[-9:]  # O'zbek raqamining oxirgi 9 ta belgisi
                for u in User.objects.filter(phone__contains=tail).only("id", "phone"):
                    du = _digits(u.phone)
                    if du == d or du.endswith(d) or d.endswith(du):
                        attrs[self.username_field] = u.phone
                        break

        data = super().validate(attrs)
        user = self.user
        data["user"] = {
            "id": user.id,
            "phone": user.phone,
            "full_name": user.full_name,
            "role": user.role,
            "branch_id": user.branch_id,
            "organization_id": user.organization_id,
            "is_platform_admin": user.is_superuser,
            "avatar": user.avatar.url if user.avatar else None,
        }
        return data


class UserSerializer(serializers.ModelSerializer):
    full_name = serializers.ReadOnlyField()

    class Meta:
        model = User
        fields = [
            "id",
            "phone",
            "email",
            "first_name",
            "last_name",
            "middle_name",
            "full_name",
            "role",
            "branch",
            "avatar",
            "is_active",
            "date_joined",
        ]
        read_only_fields = ["date_joined"]


class UserCreateSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)

    class Meta:
        model = User
        fields = [
            "phone",
            "email",
            "first_name",
            "last_name",
            "role",
            "branch",
            "password",
        ]

    def create(self, validated_data):
        password = validated_data.pop("password")
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user


class MeSerializer(serializers.ModelSerializer):
    full_name = serializers.ReadOnlyField()
    has_telegram = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "phone",
            "email",
            "first_name",
            "last_name",
            "full_name",
            "role",
            "branch_id",
            "organization_id",
            "is_platform_admin",
            "avatar",
            "has_telegram",
        ]

    is_platform_admin = serializers.BooleanField(source="is_superuser", read_only=True)

    def get_has_telegram(self, obj):
        return hasattr(obj, "telegram_profile")
