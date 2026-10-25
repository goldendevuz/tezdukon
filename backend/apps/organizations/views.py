"""
§2.2 Tashkilot API.

- Platforma admini (Django superuser): barcha tashkilotlarni ko'radi/boshqaradi,
  yangi tashkilot onboarding qiladi.
- Tashkilot egasi: faqat o'z tashkilotini ko'radi (foydalanish/limit).
"""

from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.organizations.models import Organization
from apps.organizations.serializers import OnboardSerializer, OrganizationSerializer
from apps.organizations.services import get_usage, onboard_organization


class IsPlatformAdmin(IsAuthenticated):
    """Faqat Django superuser — SaaS operatori."""

    def has_permission(self, request, view):
        return bool(super().has_permission(request, view) and request.user.is_superuser)


class OrganizationViewSet(viewsets.ModelViewSet):
    queryset = Organization.objects.order_by("name")
    serializer_class = OrganizationSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if user.is_superuser:
            return super().get_queryset()
        # Oddiy foydalanuvchi — faqat o'z tashkiloti
        return super().get_queryset().filter(id=user.organization_id)

    def _assert_platform_admin(self):
        if not self.request.user.is_superuser:
            raise PermissionDenied("Bu amal faqat platforma administratori uchun.")

    def create(self, request, *args, **kwargs):
        self._assert_platform_admin()
        return super().create(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        # Reja/limitlarni faqat platforma admini o'zgartiradi
        self._assert_platform_admin()
        return super().update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        self._assert_platform_admin()
        return super().destroy(request, *args, **kwargs)

    @action(detail=False, methods=["get"])
    def current(self, request):
        """Joriy foydalanuvchi tashkiloti va foydalanish statistikasi."""
        if not request.user.organization_id:
            return Response({"detail": "Tashkilotga biriktirilmagansiz."}, status=404)
        org = Organization.objects.get(id=request.user.organization_id)
        return Response(OrganizationSerializer(org).data)

    @action(detail=True, methods=["get"])
    def usage(self, request, pk=None):
        org = self.get_object()
        return Response(get_usage(org))

    @action(detail=False, methods=["post"])
    def onboard(self, request):
        """§2.2 Yangi tashkilot ro'yxatdan o'tishi (platforma admini)."""
        self._assert_platform_admin()
        s = OnboardSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        result = onboard_organization(**s.validated_data)
        return Response(result, status=201)
