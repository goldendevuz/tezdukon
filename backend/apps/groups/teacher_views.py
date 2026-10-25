"""Teacher dashboard views."""

from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.permissions import IsTeacher


class TeacherDashboardView(APIView):
    permission_classes = [IsTeacher]

    def get(self, request):
        from apps.groups.selectors import get_teacher_dashboard
        data = get_teacher_dashboard(request.user)
        return Response(data)


class TeacherGroupsView(APIView):
    permission_classes = [IsTeacher]

    def get(self, request):
        from apps.groups.models import Group, GroupStatus
        from apps.students.models import ATTENDING_STATUSES, Student

        groups = Group.objects.filter(
            teacher=request.user,
            status=GroupStatus.ACTIVE,
        ).select_related("branch", "course").prefetch_related("schedules")

        result = []
        for group in groups:
            # Davomat/jurnal ro'yxati bilan bir xil bo'lishi uchun sinovdagilar ham sanaladi
            active_count = Student.objects.filter(
                group=group, status__in=ATTENDING_STATUSES
            ).count()
            result.append({
                "id": group.id,
                "name": group.name,
                # Frontend bilan moslik uchun bir xil nom konvensiyasi
                "course_name": group.course.name if group.course else None,
                "branch_name": group.branch.name,
                "student_count": active_count,
                "monthly_fee": float(group.monthly_fee),
                "capacity": group.capacity,
                "status": group.status,
                "schedules": [
                    {
                        "weekday": s.weekday,
                        "weekday_display": s.get_weekday_display(),
                        "start_time": s.start_time.strftime("%H:%M"),
                        "end_time": s.end_time.strftime("%H:%M"),
                        "room": s.room,
                    }
                    for s in group.schedules.all()
                ],
            })

        return Response(result)


class TeacherGroupStudentsView(APIView):
    permission_classes = [IsTeacher]

    def get(self, request, group_id):
        from apps.groups.models import Group
        from apps.students.models import ATTENDING_STATUSES, Student
        from apps.students.serializers import StudentListSerializer

        # Teacher faqat o'z guruhini ko'ra olishi kerak
        try:
            group = Group.objects.get(id=group_id, teacher=request.user)
        except Group.DoesNotExist:
            return Response({"detail": "Ruxsat yo'q."}, status=403)

        students = Student.objects.filter(
            group=group,
            status__in=ATTENDING_STATUSES,
        ).select_related("parent").order_by("last_name")

        return Response(StudentListSerializer(students, many=True).data)
