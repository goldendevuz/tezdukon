"""
§17 Xonalar CRUD + §17 rejalashtirish sehrgari API.

Sehrgar endpointlari (barcha rejalashtirish joylarida qayta ishlatiladi):
  - POST /api/scheduling/check/      — slot konfliktini tekshiradi
  - POST /api/scheduling/available/  — bo'sh xonalarni qaytaradi
  - POST /api/scheduling/suggest/    — bo'sh vaqt oynalarini taklif qiladi
"""

from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from apps.common.permissions import IsAdmin
from apps.common.tenancy import scope_to_tenant
from apps.scheduling.models import Room
from apps.scheduling.serializers import (
    CheckConflictSerializer,
    RoomSerializer,
    SuggestSerializer,
)
from apps.scheduling.services import (
    available_rooms,
    check_conflicts,
    suggest_slots,
)
from apps.users.models import UserRole


class RoomViewSet(viewsets.ModelViewSet):
    queryset = Room.objects.select_related("branch").order_by("branch", "name")
    serializer_class = RoomSerializer
    permission_classes = [IsAdmin]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ["branch", "is_active"]
    search_fields = ["name", "floor"]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if user.role == UserRole.BRANCH_ADMIN:
            qs = qs.filter(branch=user.branch)
        return scope_to_tenant(qs, user)

    # ── §17 Sehrgar action'lari ──

    @action(detail=False, methods=["post"])
    def check(self, request):
        """Berilgan slot xona/o'qituvchi bilan to'qnashadimi."""
        s = CheckConflictSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        self._assert_branch(d["branch"])
        result = check_conflicts(
            branch_id=d["branch"], weekday=d["weekday"],
            start_time=d["start_time"], end_time=d["end_time"],
            room_id=d.get("room"), teacher_id=d.get("teacher"),
            exclude_group_id=d.get("exclude_group"),
        )
        return Response(result)

    @action(detail=False, methods=["post"])
    def available(self, request):
        """Berilgan vaqtда bo'sh xonalar."""
        s = CheckConflictSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        self._assert_branch(d["branch"])
        rooms = available_rooms(
            branch_id=d["branch"], weekday=d["weekday"],
            start_time=d["start_time"], end_time=d["end_time"],
            exclude_group_id=d.get("exclude_group"),
        )
        return Response({"rooms": rooms})

    @action(detail=False, methods=["post"])
    def suggest(self, request):
        """Bo'sh vaqt oynalarini taklif qiladi."""
        s = SuggestSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        self._assert_branch(d["branch"])
        slots = suggest_slots(
            branch_id=d["branch"], weekday=d["weekday"],
            duration_minutes=d["duration_minutes"],
            room_id=d.get("room"), teacher_id=d.get("teacher"),
            exclude_group_id=d.get("exclude_group"),
        )
        return Response({"slots": slots, "count": len(slots)})

    def _assert_branch(self, branch_id):
        """Foydalanuvchi so'ralgan filialga (tashkilotiga) ega bo'lishi kerak."""
        from apps.branches.models import Branch

        user = self.request.user
        if user.is_superuser:
            return
        if not Branch.objects.filter(id=branch_id, organization_id=user.organization_id).exists():
            raise PermissionDenied("Bu filial sizning tashkilotingizga tegishli emas.")


class GroupScheduleViewSet(viewsets.ModelViewSet):
    """
    §17 Guruh jadvali — yaratish/tahrirlashда konflikt majburlanadi.
    `force=true` yuborilsa ogohlantirish o'tkazib yuboriladi (admin qarori).
    """

    from apps.groups.models import GroupSchedule
    from apps.groups.serializers import GroupScheduleSerializer

    queryset = GroupSchedule.objects.select_related("group", "group__branch", "room_ref").order_by("weekday", "start_time")
    serializer_class = GroupScheduleSerializer
    permission_classes = [IsAdmin]
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["group", "weekday"]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if user.role == UserRole.BRANCH_ADMIN:
            qs = qs.filter(group__branch=user.branch)
        return scope_to_tenant(qs, user, branch_path="group__branch")

    def _enforce(self, serializer):
        from rest_framework.exceptions import ValidationError

        data = serializer.validated_data
        group = data.get("group") or getattr(serializer.instance, "group", None)
        if not group or not group.branch_id:
            serializer.save()
            return

        force = str(self.request.data.get("force", "")).lower() in ("1", "true", "yes")
        result = check_conflicts(
            branch_id=group.branch_id,
            weekday=data["weekday"],
            start_time=data["start_time"],
            end_time=data["end_time"],
            room_id=data["room_ref"].id if data.get("room_ref") else None,
            teacher_id=group.teacher_id,
            exclude_group_id=group.id,
        )
        if result["has_conflict"] and not force:
            raise ValidationError({
                "conflict": result,
                "detail": "Xona yoki o'qituvchi vaqti band. Majburlash uchun force=true yuboring.",
            })
        serializer.save()

    def perform_create(self, serializer):
        self._enforce(serializer)

    def perform_update(self, serializer):
        self._enforce(serializer)
