"""Attendance views."""

from datetime import date

from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from apps.attendance.models import Attendance
from apps.attendance.serializers import (
    AdminCorrectionSerializer,
    AttendanceLockSerializer,
    AttendanceSerializer,
    BulkAttendanceSerializer,
)
from apps.attendance.services import (
    admin_correction as run_admin_correction,
    bulk_create_attendance,
    can_edit_attendance,
    edit_denied_message,
    get_group_monthly_attendance,
    set_attendance_lock,
)
from apps.common.permissions import CanMarkAttendance, IsAdmin
from apps.users.models import UserRole


class AttendanceViewSet(viewsets.ModelViewSet):
    queryset = Attendance.objects.select_related(
        "student", "group", "group__teacher", "branch", "teacher", "marked_by", "updated_by"
    ).order_by("-lesson_date")

    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ["group", "branch", "status", "lesson_date"]
    search_fields = ["student__first_name", "student__last_name"]

    def filter_queryset(self, queryset):
        qs = super().filter_queryset(queryset)
        date_from = self.request.query_params.get("date_from")
        date_to = self.request.query_params.get("date_to")
        if date_from:
            qs = qs.filter(lesson_date__gte=date_from)
        if date_to:
            qs = qs.filter(lesson_date__lte=date_to)
        return qs

    def get_permissions(self):
        if self.action in ("admin_correction", "bulk_lock"):
            return [IsAdmin()]
        return [CanMarkAttendance()]

    def get_serializer_class(self):
        if self.action == "bulk_create":
            return BulkAttendanceSerializer
        return AttendanceSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user

        if user.role in (UserRole.TEACHER, UserRole.ASSISTANT_TEACHER):
            return qs.filter(teacher=user)
        elif user.role == UserRole.BRANCH_ADMIN:
            return qs.filter(branch=user.branch)
        elif user.has_full_access:
            return qs

        return qs.filter(branch=user.branch)

    def update(self, request, *args, **kwargs):
        """PATCH/PUT — vaqt-oynasi / huquq tekshiruvi bilan."""
        attendance = self.get_object()
        allowed, code = can_edit_attendance(
            request.user, attendance.group, attendance.lesson_date, attendance
        )
        if not allowed:
            raise PermissionDenied(edit_denied_message(code))
        return super().update(request, *args, **kwargs)

    def perform_update(self, serializer):
        serializer.save(updated_by=self.request.user)

    @action(detail=False, methods=["post"], url_path="bulk-create")
    def bulk_create(self, request):
        serializer = BulkAttendanceSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        records = bulk_create_attendance(
            group_id=serializer.validated_data["group_id"],
            lesson_date=serializer.validated_data["lesson_date"],
            records=serializer.validated_data["records"],
            marked_by=request.user,
        )

        return Response(
            {"created": len(records), "message": "Davomat muvaffaqiyatli saqlandi."},
            status=status.HTTP_201_CREATED,
        )

    @action(detail=False, methods=["get"], url_path="monthly")
    def monthly(self, request):
        """Guruhning oylik davomat jadvali (grid format)."""
        from apps.groups.models import Group

        group_id = request.query_params.get("group")
        month_str = request.query_params.get("month")  # YYYY-MM
        if not group_id or not month_str:
            raise ValidationError("group va month (YYYY-MM) parametrlari kerak.")

        try:
            year, month = (int(x) for x in month_str.split("-"))
        except (ValueError, TypeError):
            raise ValidationError("month formati noto'g'ri — YYYY-MM kerak.")

        try:
            group = Group.objects.select_related("teacher", "branch").get(pk=group_id)
        except Group.DoesNotExist:
            return Response({"detail": "Guruh topilmadi"}, status=404)

        # Branch admin / teacher scope tekshiruvi
        user = request.user
        if user.role in (UserRole.TEACHER, UserRole.ASSISTANT_TEACHER):
            if group.teacher_id != user.id:
                raise PermissionDenied("Bu guruh sizga biriktirilmagan.")
        elif user.role == UserRole.BRANCH_ADMIN and group.branch_id != user.branch_id:
            raise PermissionDenied("Bu guruh boshqa filialga tegishli.")

        data = get_group_monthly_attendance(group, year, month, user)
        return Response(data)

    @action(detail=True, methods=["post"], url_path="admin-correction")
    def admin_correction(self, request, pk=None):
        """Admin o'tgan/qulflangan davomatni correction_reason bilan tuzatadi."""
        attendance = self.get_object()
        serializer = AdminCorrectionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        updated = run_admin_correction(
            attendance=attendance,
            new_status=serializer.validated_data["status"],
            reason=serializer.validated_data.get("reason", ""),
            correction_reason=serializer.validated_data["correction_reason"],
            user=request.user,
        )
        return Response(AttendanceSerializer(updated).data)

    @action(detail=False, methods=["post"], url_path="bulk-lock")
    def bulk_lock(self, request):
        """Admin davomat yozuvlarini lock/unlock qiladi."""
        serializer = AttendanceLockSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        count = set_attendance_lock(
            attendance_ids=serializer.validated_data["attendance_ids"],
            locked=serializer.validated_data["locked"],
            user=request.user,
        )
        return Response({"updated": count})

    @action(detail=True, methods=["get"], url_path="history")
    def history(self, request, pk=None):
        """Davomat yozuvi uchun audit tarixi (kim, qachon, nima o'zgartirdi)."""
        from apps.audit.models import AuditLog

        attendance = self.get_object()
        logs = AuditLog.objects.filter(
            object_type="Attendance", object_id=attendance.id
        ).select_related("user").order_by("-created_at")[:50]

        result = [
            {
                "action": log.action,
                "user": log.user.full_name if log.user else "Tizim",
                "before": log.before_data,
                "after": log.after_data,
                "created_at": log.created_at.isoformat(),
            }
            for log in logs
        ]
        return Response(result)

    @action(detail=False, methods=["get"], url_path="student/(?P<student_id>[0-9]+)/monthly")
    def student_monthly(self, request, student_id=None):
        """O'quvchining oylik davomat xulosasi."""
        from apps.attendance.services import get_student_attendance_summary

        month_str = request.query_params.get("month")
        if month_str:
            try:
                year, month = (int(x) for x in month_str.split("-"))
            except (ValueError, TypeError):
                raise ValidationError("month formati noto'g'ri — YYYY-MM kerak.")
        else:
            today = date.today()
            year, month = today.year, today.month

        summary = get_student_attendance_summary(int(student_id), year, month)
        records = Attendance.objects.filter(
            student_id=student_id, lesson_date__year=year, lesson_date__month=month
        ).select_related("group").order_by("lesson_date")

        return Response({
            "summary": summary,
            "records": AttendanceSerializer(records, many=True).data,
        })

    @action(detail=False, methods=["get"], url_path="group/(?P<group_id>[0-9]+)/monthly")
    def group_monthly(self, request, group_id=None):
        """Guruhning oylik davomati (tekis ro'yxat — eski endpoint)."""
        year = int(request.query_params.get("year", date.today().year))
        month = int(request.query_params.get("month", date.today().month))

        data = Attendance.objects.filter(
            group_id=group_id,
            lesson_date__year=year,
            lesson_date__month=month,
        ).select_related("student").order_by("lesson_date", "student__last_name")

        return Response(AttendanceSerializer(data, many=True).data)
