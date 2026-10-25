"""
§7.4 Kunlik jurnal views.

Ruxsat qoidalari (§3.1):
  - Tarbiyachi  → faqat o'z guruhidagi bolalar
  - Ota-ona     → faqat o'z farzandlari (o'qish + ko'rdim + izoh)
  - Admin       → filial doirasidagi barcha
"""

from datetime import date

from django.utils import timezone
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.daily_reports.models import DailyReport, ReportStatus
from apps.daily_reports.serializers import DailyReportSerializer, ParentCommentSerializer
from apps.users.models import UserRole


class DailyReportViewSet(viewsets.ModelViewSet):
    queryset = DailyReport.objects.select_related(
        "student", "group", "branch", "created_by"
    ).order_by("-report_date", "student__last_name")
    serializer_class = DailyReportSerializer
    permission_classes = [IsAuthenticated]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ["student", "group", "branch", "status", "report_date"]
    search_fields = ["student__first_name", "student__last_name"]

    # ── Scope ──
    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user

        if user.role == UserRole.PARENT:
            return qs.filter(student__parent__user=user, status__in=[
                ReportStatus.SENT, ReportStatus.VIEWED, ReportStatus.COMMENTED,
            ])
        if user.is_teacher:
            return qs.filter(group__teacher=user)
        if user.role == UserRole.BRANCH_ADMIN:
            return qs.filter(branch=user.branch)
        if user.has_full_access:
            return qs
        return qs.filter(branch=user.branch)

    # ── Yozish huquqi ──
    def _assert_staff(self):
        user = self.request.user
        if user.role == UserRole.PARENT:
            raise PermissionDenied("Ota-ona kunlik hisobotni tahrirlay olmaydi.")

    def perform_create(self, serializer):
        self._assert_staff()
        student = serializer.validated_data["student"]
        user = self.request.user

        if user.is_teacher and not (student.group and student.group.teacher_id == user.id):
            raise PermissionDenied("Bu bola sizning guruhingizda emas.")

        serializer.save(
            created_by=user,
            group=student.group,
            branch=student.branch,
            status=ReportStatus.IN_PROGRESS,
        )

    # Ruxsat serializer validatsiyasidan oldin tekshiriladi —
    # aks holda ota-ona noto'g'ri payload uchun 400 (403 emas) oladi.
    def create(self, request, *args, **kwargs):
        self._assert_staff()
        return super().create(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        self._assert_staff()
        return super().update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        self._assert_staff()
        return super().destroy(request, *args, **kwargs)

    def perform_update(self, serializer):
        self._assert_staff()
        report = self.get_object()
        if not report.is_editable_by_staff and not self.request.user.has_full_access:
            raise PermissionDenied(
                "Hisobot yuborilgan — tahrirlash uchun adminga murojaat qiling."
            )
        serializer.save(updated_by=self.request.user)

    # ── §7.4 Guruh + kun ekrani ──
    @action(detail=False, methods=["get"], url_path="group-day")
    def group_day(self, request):
        """Guruhdagi barcha bolalar va ularning shu kungi hisoboti (bor yoki yo'q)."""
        from apps.groups.models import Group
        from apps.students.models import ATTENDING_STATUSES, Student

        group_id = request.query_params.get("group")
        day = request.query_params.get("date") or date.today().isoformat()
        if not group_id:
            raise ValidationError("group parametri kerak.")

        try:
            group = Group.objects.select_related("teacher").get(pk=group_id)
        except Group.DoesNotExist:
            return Response({"detail": "Guruh topilmadi"}, status=404)

        user = request.user
        if user.is_teacher and group.teacher_id != user.id:
            raise PermissionDenied("Bu guruh sizga biriktirilmagan.")
        if user.role == UserRole.PARENT:
            raise PermissionDenied("Ruxsat yo'q.")

        children = Student.objects.filter(
            group=group, status__in=ATTENDING_STATUSES
        ).order_by("last_name", "first_name")

        reports = {
            r.student_id: r
            for r in DailyReport.objects.filter(group=group, report_date=day)
        }

        rows = []
        for c in children:
            rep = reports.get(c.id)
            rows.append({
                "student_id": c.id,
                "full_name": c.full_name,
                "report": DailyReportSerializer(rep).data if rep else None,
            })

        filled = sum(1 for r in rows if r["report"])
        sent = sum(
            1 for r in rows
            if r["report"] and r["report"]["status"] in ("SENT", "VIEWED", "COMMENTED")
        )

        return Response({
            "group": {"id": group.id, "name": group.name},
            "date": day,
            "totals": {"children": len(rows), "filled": filled, "sent": sent},
            "rows": rows,
        })

    # ── Yuborish ──
    @action(detail=True, methods=["post"])
    def send(self, request, pk=None):
        """Hisobotni ota-onaga yuborish (§30 mezon №14)."""
        self._assert_staff()
        report = self.get_object()

        if report.status in (ReportStatus.SENT, ReportStatus.VIEWED, ReportStatus.COMMENTED):
            raise ValidationError("Hisobot allaqachon yuborilgan.")

        report.status = ReportStatus.SENT
        report.sent_at = timezone.now()
        report.save(update_fields=["status", "sent_at", "updated_at"])

        _notify_parent(report)
        return Response(DailyReportSerializer(report).data)

    # ── Ota-ona: ko'rdim ──
    @action(detail=True, methods=["post"], url_path="mark-viewed")
    def mark_viewed(self, request, pk=None):
        report = self.get_object()
        if request.user.role != UserRole.PARENT:
            raise PermissionDenied("Faqat ota-ona belgilay oladi.")

        if report.status == ReportStatus.SENT:
            report.status = ReportStatus.VIEWED
            report.viewed_at = timezone.now()
            report.save(update_fields=["status", "viewed_at", "updated_at"])
        return Response(DailyReportSerializer(report).data)

    # ── Ota-ona: izoh ──
    @action(detail=True, methods=["post"])
    def comment(self, request, pk=None):
        report = self.get_object()
        if request.user.role != UserRole.PARENT:
            raise PermissionDenied("Faqat ota-ona izoh qoldira oladi.")

        s = ParentCommentSerializer(data=request.data)
        s.is_valid(raise_exception=True)

        report.parent_comment = s.validated_data["comment"]
        report.parent_commented_at = timezone.now()
        report.status = ReportStatus.COMMENTED
        if not report.viewed_at:
            report.viewed_at = timezone.now()
        report.save(update_fields=[
            "parent_comment", "parent_commented_at", "status", "viewed_at", "updated_at",
        ])
        return Response(DailyReportSerializer(report).data)


def _notify_parent(report: DailyReport):
    """Ota-onaga bildirishnoma — xato yuborishni buzmasligi kerak."""
    try:
        from apps.notifications.models import NotificationType
        from apps.notifications.services import create_notification

        parent = report.student.parent
        if not parent or not parent.user:
            return

        create_notification(
            user=parent.user,
            title="Kunlik hisobot tayyor",
            message=f"{report.student.full_name} uchun {report.report_date} kunlik hisoboti yuborildi.",
            notification_type=NotificationType.DAILY_REPORT,
            related_object=report,
        )
    except Exception:  # noqa: BLE001
        import logging
        logging.getLogger(__name__).warning("Kunlik hisobot bildirishnomasi yuborilmadi", exc_info=True)
