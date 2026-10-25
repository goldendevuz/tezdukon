"""Parent dashboard views."""

from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.permissions import IsParent


class ParentDashboardView(APIView):
    permission_classes = [IsParent]

    def get(self, request):
        from apps.parents.selectors import get_parent_dashboard

        try:
            parent = request.user.parent_profile
        except Exception:
            return Response({"detail": "Ota-ona profili topilmadi."}, status=404)

        data = get_parent_dashboard(parent)
        return Response(data)


class ParentChildPaymentView(APIView):
    permission_classes = [IsParent]

    def get(self, request, child_id):
        from apps.students.models import Student
        from apps.payments.services import calculate_student_debt
        from apps.payments.models import Payment, PaymentStatus

        try:
            parent = request.user.parent_profile
        except Exception:
            return Response({"detail": "Ota-ona profili topilmadi."}, status=404)

        # Object-level permission: faqat o'z farzandi
        try:
            student = parent.children.get(id=child_id)
        except Student.DoesNotExist:
            return Response({"detail": "Ruxsat yo'q."}, status=403)

        debt_info = calculate_student_debt(student)
        payments = Payment.objects.filter(
            student=student,
            status=PaymentStatus.CONFIRMED,
        ).order_by("-payment_date")[:24]

        from apps.payments.serializers import PaymentSerializer
        return Response(
            {
                "student_name": student.full_name,
                "group": student.group.name if student.group else None,
                "monthly_fee": float(student.group.monthly_fee) if student.group else 0,
                **{k: float(v) if hasattr(v, "__float__") else v for k, v in debt_info.items()},
                "payments": PaymentSerializer(payments, many=True).data,
            }
        )


class ParentChildAttendanceView(APIView):
    permission_classes = [IsParent]

    def get(self, request, child_id):
        from apps.students.models import Student
        from apps.attendance.services import get_student_attendance_summary
        from apps.attendance.models import Attendance
        from apps.attendance.serializers import AttendanceSerializer
        import datetime

        try:
            parent = request.user.parent_profile
            student = parent.children.get(id=child_id)
        except Exception:
            return Response({"detail": "Ruxsat yo'q."}, status=403)

        today = datetime.date.today()
        year = int(request.query_params.get("year", today.year))
        month = int(request.query_params.get("month", today.month))

        summary = get_student_attendance_summary(student.id, year, month)

        records = Attendance.objects.filter(
            student=student,
            lesson_date__year=year,
            lesson_date__month=month,
        ).order_by("lesson_date")

        return Response(
            {
                "summary": summary,
                "records": AttendanceSerializer(records, many=True).data,
            }
        )
