"""
§18.2–18.3 Sog'liq API.

Scope: hamshira/admin/egasi — filial doirasidagi barcha bolalar;
ota-ona — faqat o'z farzandlari, faqat o'qish.
Tarbiyachi umuman kirolmaydi.
"""

from django.shortcuts import get_object_or_404
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from apps.common.permissions import MEDICAL_STAFF_ROLES, CanAccessMedicalData
from apps.health.models import HealthProfile, MedicationOrder, Vaccination
from apps.health.serializers import (
    AdministerSerializer,
    CancelSerializer,
    HealthProfileSerializer,
    MedicationAdministrationSerializer,
    MedicationOrderSerializer,
    VaccinationSerializer,
)
from apps.health.services import activate_order, cancel_order, complete_order
from apps.health.services import administer as administer_medication
from apps.users.models import UserRole


class MedicalScopedMixin:
    permission_classes = [CanAccessMedicalData]

    def _scope(self, qs):
        user = self.request.user
        if user.role == UserRole.PARENT:
            return qs.filter(student__parent__user=user)
        if user.role in (UserRole.BRANCH_ADMIN, UserRole.NURSE) and user.branch_id:
            return qs.filter(student__branch_id=user.branch_id)
        return qs

    def get_queryset(self):
        return self._scope(super().get_queryset())

    def _assert_staff(self):
        if self.request.user.role not in MEDICAL_STAFF_ROLES:
            raise PermissionDenied("Tibbiy ma'lumotni faqat vakolatli xodim o'zgartiradi.")

    def create(self, request, *args, **kwargs):
        self._assert_staff()
        return super().create(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        self._assert_staff()
        return super().update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        self._assert_staff()
        return super().destroy(request, *args, **kwargs)


class HealthProfileViewSet(MedicalScopedMixin, viewsets.ModelViewSet):
    queryset = HealthProfile.objects.select_related("student").order_by("student__last_name")
    serializer_class = HealthProfileSerializer
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["student"]

    def perform_create(self, serializer):
        serializer.save(updated_by=self.request.user)

    def perform_update(self, serializer):
        serializer.save(updated_by=self.request.user)


class VaccinationViewSet(MedicalScopedMixin, viewsets.ModelViewSet):
    queryset = Vaccination.objects.select_related("student")
    serializer_class = VaccinationSerializer
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["student"]

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)


class MedicationOrderViewSet(MedicalScopedMixin, viewsets.ModelViewSet):
    queryset = MedicationOrder.objects.select_related(
        "student", "responsible"
    ).prefetch_related("administrations__given_by")
    serializer_class = MedicationOrderSerializer
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["student", "status"]

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

    def destroy(self, request, *args, **kwargs):
        # §14.7 tamoyili: tibbiy yozuv o'chirilmaydi — bekor qilinadi.
        raise PermissionDenied("Dori tayinlovi o'chirilmaydi — 'cancel' amalidan foydalaning.")

    @action(detail=True, methods=["post"])
    def activate(self, request, pk=None):
        self._assert_staff()
        order = activate_order(self.get_object(), request.user)
        return Response(MedicationOrderSerializer(order).data)

    @action(detail=True, methods=["post"])
    def administer(self, request, pk=None):
        self._assert_staff()
        s = AdministerSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        record = administer_medication(
            self.get_object(), request.user,
            dose_given=s.validated_data["dose_given"],
            given_at=s.validated_data.get("given_at"),
            note=s.validated_data.get("note", ""),
        )
        return Response(MedicationAdministrationSerializer(record).data, status=201)

    @action(detail=True, methods=["post"])
    def complete(self, request, pk=None):
        self._assert_staff()
        order = complete_order(self.get_object(), request.user)
        return Response(MedicationOrderSerializer(order).data)

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        self._assert_staff()
        s = CancelSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        order = cancel_order(self.get_object(), request.user, s.validated_data["reason"])
        return Response(MedicationOrderSerializer(order).data)

    @action(detail=True, methods=["post"], url_path="parent-consent")
    def parent_consent(self, request, pk=None):
        """Ota-ona roziligini beradi — ota-onaning yagona yozish amali (§18.3)."""
        user = request.user
        if user.role != UserRole.PARENT:
            raise PermissionDenied("Rozilikni faqat ota-ona beradi.")

        # get_object() ishlatilmaydi: object-permission ota-onaga yozishni taqiqlaydi.
        # Queryset allaqachon faqat shu ota-onaning farzandlari bilan chegaralangan.
        order = get_object_or_404(self.get_queryset(), pk=pk)

        order.parent_consent = True
        order.save(update_fields=["parent_consent", "updated_at"])

        from apps.audit.services import log_action

        log_action(
            user=user, action="MEDICATION_PARENT_CONSENT", obj=order,
            after_data={"parent_consent": True},
        )
        return Response(MedicationOrderSerializer(order).data)
