from datetime import date

from django.db.models import Count, Max, Min, Q, Sum
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common.mixins import ResponsibilityMixin
from apps.groups.models import Group
from apps.groups.serializers import GroupSerializer
from apps.common.permissions import IsAdmin
from apps.users.models import UserRole


class GroupViewSet(ResponsibilityMixin, viewsets.ModelViewSet):
    responsibility_roles = ("GROUP_TEACHER", "GROUP_ASSISTANT")

    queryset = Group.objects.select_related(
        "branch", "course", "teacher", "assistant_teacher"
    ).prefetch_related("schedules").order_by("branch", "name")
    serializer_class = GroupSerializer
    permission_classes = [IsAdmin]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ["branch", "status", "course", "teacher"]
    search_fields = ["name", "teacher__first_name", "teacher__last_name"]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if user.role == UserRole.BRANCH_ADMIN:
            return qs.filter(branch=user.branch)
        if user.role in (UserRole.TEACHER, UserRole.ASSISTANT_TEACHER):
            return qs.filter(teacher=user)
        # §2.2 Owner/super_admin/admin — faqat o'z tashkiloti
        from apps.common.tenancy import scope_to_tenant

        return scope_to_tenant(qs, user)

    @action(detail=True, methods=["get"], url_path="detail")
    def detail_info(self, request, pk=None):
        """
        Guruh bo'yicha to'liq ma'lumot: ustoz (+ almashish tarixi),
        moliya (tushum + to'lov tarixi), o'quvchilar va davomat.
        """
        from apps.students.models import Student, StudentStatus
        from apps.payments.models import Payment, PaymentStatus
        from apps.attendance.models import Attendance, AttendanceStatus, PRESENT_STATUSES
        from apps.schedules.models import LessonInstance

        group = self.get_object()
        today = date.today()

        # ── Ustoz va o'rinbosar ──
        teacher = group.teacher
        assistant = group.assistant_teacher

        # Ustoz almashish tarixi — haqiqiy darslardan (LessonInstance)
        teacher_history = []
        th = (
            LessonInstance.objects.filter(group=group, teacher__isnull=False)
            .values("teacher", "teacher__first_name", "teacher__last_name", "teacher__phone")
            .annotate(first=Min("lesson_date"), last=Max("lesson_date"), lessons=Count("id"))
            .order_by("-last")
        )
        for r in th:
            teacher_history.append({
                "teacher_id": r["teacher"],
                "name": f"{r['teacher__last_name']} {r['teacher__first_name']}".strip(),
                "phone": r["teacher__phone"],
                "first_date": r["first"],
                "last_date": r["last"],
                "lessons_count": r["lessons"],
                "is_current": r["teacher"] == group.teacher_id,
            })

        # ── O'quvchilar ──
        students_qs = Student.objects.filter(group=group).select_related("parent").order_by("last_name", "first_name")
        active_students = [s for s in students_qs if s.status == StudentStatus.ACTIVE]
        students = [
            {
                "id": s.id,
                "full_name": s.full_name,
                "phone": s.phone,
                "status": s.status,
                "parent_name": s.parent.full_name if s.parent else None,
                "parent_phone": s.parent.phone if s.parent else None,
            }
            for s in students_qs
        ]

        # ── Moliya ──
        pay_agg = Payment.objects.filter(group=group).aggregate(
            confirmed=Sum("amount", filter=Q(status=PaymentStatus.CONFIRMED)),
            refunded=Sum("amount", filter=Q(status=PaymentStatus.REFUNDED)),
            confirmed_month=Sum(
                "amount",
                filter=Q(status=PaymentStatus.CONFIRMED, payment_date__year=today.year, payment_date__month=today.month),
            ),
            count=Count("id", filter=Q(status=PaymentStatus.CONFIRMED)),
        )
        income_total = float((pay_agg["confirmed"] or 0) - (pay_agg["refunded"] or 0))
        income_month = float(pay_agg["confirmed_month"] or 0)
        expected_monthly = float(group.monthly_fee or 0) * len(active_students)

        # To'lov tarixi — barcha to'lovlar (oylik guruhlash + Jami tushumga mos kelishi uchun)
        recent_payments = []
        pay_rows = (
            Payment.objects.filter(group=group)
            .select_related("student")
            .order_by("-payment_date", "-created_at")[:500]
        )
        method_choices = dict(Payment._meta.get_field("method").choices)
        status_choices = dict(Payment._meta.get_field("status").choices)
        for p in pay_rows:
            recent_payments.append({
                "id": p.id,
                "student_name": p.student.full_name if p.student else "—",
                "amount": float(p.amount),
                "payment_date": p.payment_date,
                "payment_month": p.payment_month,
                "payment_year": p.payment_year,
                "method_display": method_choices.get(p.method, p.method),
                "status": p.status,
                "status_display": status_choices.get(p.status, p.status),
            })

        # ── Davomat ──
        att_agg = Attendance.objects.filter(group=group).aggregate(
            total=Count("id"),
            present=Count("id", filter=Q(status=AttendanceStatus.PRESENT)),
            late=Count("id", filter=Q(status=AttendanceStatus.LATE)),
            absent=Count("id", filter=Q(status=AttendanceStatus.ABSENT)),
            unexcused=Count("id", filter=Q(status=AttendanceStatus.UNEXCUSED)),
            excused=Count("id", filter=Q(status=AttendanceStatus.EXCUSED)),
            # §12.2 — barcha "kelgan" statuslar
            attended=Count("id", filter=Q(status__in=PRESENT_STATUSES)),
        )
        total_att = att_agg["total"] or 0
        attendance_rate = round((att_agg["attended"] or 0) / total_att * 100) if total_att else 0

        # Oxirgi dars kunlari bo'yicha xulosa
        recent_lessons = []
        lesson_dates = (
            Attendance.objects.filter(group=group)
            .values("lesson_date")
            .annotate(
                present=Count("id", filter=Q(status__in=PRESENT_STATUSES)),
                absent=Count("id", filter=Q(status__in=[AttendanceStatus.ABSENT, AttendanceStatus.UNEXCUSED])),
                excused=Count("id", filter=Q(status=AttendanceStatus.EXCUSED)),
                total=Count("id"),
            )
            .order_by("-lesson_date")[:10]
        )
        for r in lesson_dates:
            recent_lessons.append({
                "date": r["lesson_date"],
                "present": r["present"],
                "absent": r["absent"],
                "excused": r["excused"],
                "total": r["total"],
            })

        return Response({
            "group": {
                "id": group.id,
                "name": group.name,
                "branch": group.branch_id,
                "branch_name": group.branch.name if group.branch else None,
                "course_name": group.course.name if group.course else None,
                "room": group.room,
                "capacity": group.capacity,
                "status": group.status,
                "monthly_fee": float(group.monthly_fee or 0),
                "start_date": group.start_date,
                "end_date": group.end_date,
                "notes": group.notes,
                "schedules": [
                    {
                        "id": s.id,
                        "weekday": s.weekday,
                        "weekday_display": s.get_weekday_display(),
                        "start_time": s.start_time.strftime("%H:%M"),
                        "end_time": s.end_time.strftime("%H:%M"),
                        "room": s.room_ref.name if s.room_ref else s.room,
                        "room_ref": s.room_ref_id,
                        "effective_from": s.effective_from.isoformat() if s.effective_from else None,
                    }
                    for s in group.schedules.all()
                ],
            },
            "teacher": {
                "id": teacher.id if teacher else None,
                "name": teacher.full_name if teacher else None,
                "phone": teacher.phone if teacher else None,
            } if teacher else None,
            "assistant": {
                "name": assistant.full_name,
                "phone": assistant.phone,
            } if assistant else None,
            "teacher_history": teacher_history,
            "students": students,
            "active_count": len(active_students),
            "finance": {
                "income_total": income_total,
                "income_month": income_month,
                "expected_monthly": expected_monthly,
                "payment_count": pay_agg["count"] or 0,
            },
            "payment_history": recent_payments,
            "attendance": {
                "total": total_att,
                "present": att_agg["present"] or 0,
                "late": att_agg["late"] or 0,
                "absent": att_agg["absent"] or 0,
                "unexcused": att_agg["unexcused"] or 0,
                "excused": att_agg["excused"] or 0,
                "rate": attendance_rate,
                "recent_lessons": recent_lessons,
            },
        })
