from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common.permissions import IsAdmin, CanMarkAttendance
from apps.schedules.models import LessonInstance
from apps.schedules.serializers import LessonInstanceSerializer
from apps.users.models import UserRole


class LessonInstanceViewSet(viewsets.ModelViewSet):
    queryset = LessonInstance.objects.select_related(
        "group", "group__course", "teacher", "substitute_teacher", "branch"
    ).order_by("lesson_date", "start_time")
    serializer_class = LessonInstanceSerializer
    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ["group", "teacher", "branch", "room", "status", "lesson_date"]
    search_fields = ["group__name", "teacher__first_name", "teacher__last_name", "room", "topic"]

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [CanMarkAttendance()]
        return [IsAdmin()]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user

        if user.role in (UserRole.TEACHER, UserRole.ASSISTANT_TEACHER):
            qs = qs.filter(teacher=user)
        elif user.role == UserRole.BRANCH_ADMIN:
            qs = qs.filter(branch=user.branch)

        date_from = self.request.query_params.get("date_from")
        date_to = self.request.query_params.get("date_to")
        if date_from:
            qs = qs.filter(lesson_date__gte=date_from)
        if date_to:
            qs = qs.filter(lesson_date__lte=date_to)
        return qs

    @action(detail=False, methods=["get"], url_path="room-availability")
    def room_availability(self, request):
        """Xona band/bo'sh holati — haftalik."""
        date_from = request.query_params.get("date_from")
        date_to = request.query_params.get("date_to")
        branch_id = request.query_params.get("branch")

        if not date_from or not date_to:
            return Response({"detail": "date_from va date_to kerak"}, status=400)

        qs = LessonInstance.objects.filter(
            lesson_date__gte=date_from,
            lesson_date__lte=date_to,
            status__in=["SCHEDULED", "COMPLETED"],
        ).select_related("group", "teacher")

        if branch_id:
            qs = qs.filter(branch_id=branch_id)

        result = []
        for lesson in qs.order_by("room", "lesson_date", "start_time"):
            result.append({
                "room": lesson.room or "Xona yo'q",
                "lesson_date": str(lesson.lesson_date),
                "start_time": str(lesson.start_time),
                "end_time": str(lesson.end_time),
                "group_name": lesson.group.name if lesson.group else "",
                "teacher_name": lesson.teacher.full_name if lesson.teacher else "",
                "status": lesson.status,
                "topic": lesson.topic,
            })

        return Response(result)

    @action(detail=False, methods=["post"], url_path="generate-month")
    def generate_month(self, request):
        """Guruh jadvalidan bir oylik darslarni avtomatik yaratadi."""
        from apps.groups.models import Group, GroupSchedule
        import datetime

        group_id = request.data.get("group_id")
        year = int(request.data.get("year", datetime.date.today().year))
        month = int(request.data.get("month", datetime.date.today().month))

        try:
            group = Group.objects.select_related("teacher", "branch").get(pk=group_id)
        except Group.DoesNotExist:
            return Response({"detail": "Guruh topilmadi"}, status=404)

        schedules = GroupSchedule.objects.filter(group=group)
        if not schedules.exists():
            return Response({"detail": "Guruhning dars jadvali yo'q"}, status=400)

        # Oyning barcha kunlarini aylanib chiqqanamiz
        first_day = datetime.date(year, month, 1)
        if month == 12:
            last_day = datetime.date(year + 1, 1, 1) - datetime.timedelta(days=1)
        else:
            last_day = datetime.date(year, month + 1, 1) - datetime.timedelta(days=1)

        created = []
        current = first_day
        while current <= last_day:
            weekday = current.isoweekday()  # 1=Mon, 7=Sun
            for sched in schedules:
                if sched.weekday == weekday:
                    lesson, is_new = LessonInstance.objects.get_or_create(
                        group=group,
                        lesson_date=current,
                        start_time=sched.start_time,
                        defaults={
                            "teacher": group.teacher,
                            "branch": group.branch,
                            "room": sched.room or group.room,
                            "end_time": sched.end_time,
                            "status": "SCHEDULED",
                        },
                    )
                    if is_new:
                        created.append(str(current))
            current += datetime.timedelta(days=1)

        return Response({"created": len(created), "dates": created})