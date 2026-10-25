"""Student views."""

from datetime import date

from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, viewsets
from rest_framework.response import Response
from rest_framework.decorators import action

from apps.common.mixins import ResponsibilityMixin
from apps.common.permissions import IsAdmin, CanViewStudent
from apps.students.models import Student
from apps.students.serializers import StudentListSerializer, StudentDetailSerializer
from apps.users.models import UserRole


def _years_ago(years: int) -> date:
    """Bugundan N yil oldingi sana (29-fevral xavfsiz)."""
    today = date.today()
    try:
        return today.replace(year=today.year - years)
    except ValueError:  # 29-fevral
        return today.replace(year=today.year - years, day=28)


class StudentViewSet(ResponsibilityMixin, viewsets.ModelViewSet):
    queryset = Student.objects.select_related(
        "parent", "group", "branch", "group__teacher"
    ).order_by("last_name", "first_name")

    responsibility_roles = ("STUDENT_PARENT",)

    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ["branch", "group", "status", "gender", "source"]
    search_fields = ["first_name", "last_name", "phone", "parent__phone", "parent__full_name"]
    ordering_fields = ["last_name", "enrollment_date", "created_at"]

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [CanViewStudent()]
        return [IsAdmin()]

    def get_serializer_class(self):
        if self.action == "retrieve":
            return StudentDetailSerializer
        return StudentListSerializer

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        # Qarz/haqdor holatini ustunda ko'rsatish uchun balanslarni bir marta hisoblaymiz
        if self.action == "list":
            from apps.payments.services import get_student_balances
            ctx["balances"] = get_student_balances()
        return ctx

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user

        if user.role in (UserRole.TEACHER, UserRole.ASSISTANT_TEACHER):
            return qs.filter(group__teacher=user)
        elif user.role == UserRole.BRANCH_ADMIN:
            return qs.filter(branch=user.branch)
        elif user.role == UserRole.PARENT:
            return qs.filter(parent__user=user)
        elif user.has_full_access:
            # §2.2 Owner/super_admin — faqat o'z tashkiloti
            from apps.common.tenancy import scope_to_tenant

            return scope_to_tenant(qs, user)

        return qs.filter(branch=user.branch)

    def perform_create(self, serializer):
        # §2.2 Bola limitini tekshiramiz
        from apps.organizations.models import Organization
        from apps.organizations.services import check_student_limit

        org_id = getattr(self.request.user, "organization_id", None)
        if org_id:
            check_student_limit(Organization.objects.filter(id=org_id).first())
        serializer.save()

    def filter_queryset(self, queryset):
        """§22.6 — qarzdorlik va yosh bo'yicha qo'shimcha filtrlar."""
        qs = super().filter_queryset(queryset)
        params = self.request.query_params

        # Yosh (tug'ilgan sanadan)
        age_min = params.get("age_min")
        age_max = params.get("age_max")
        if age_min:
            # yosh >= age_min  =>  birth_date <= bugun - age_min yil
            qs = qs.filter(birth_date__lte=_years_ago(int(age_min)))
        if age_max:
            # yosh <= age_max  =>  birth_date >= bugun - (age_max+1) yil
            qs = qs.filter(birth_date__gte=_years_ago(int(age_max) + 1))

        # Qarzdorlik
        has_debt = params.get("has_debt")
        if has_debt in ("true", "false"):
            from apps.payments.services import get_student_debts
            debtor_ids = list(get_student_debts().keys())
            qs = qs.filter(id__in=debtor_ids) if has_debt == "true" else qs.exclude(id__in=debtor_ids)

        return qs

    @action(detail=False, methods=["get"])
    def stats(self, request):
        """Status bo'yicha sonlar — status tablari uchun (§22.6)."""
        from apps.students.models import StudentStatus

        # Scope saqlanadi, lekin status filtri hisobga olinmaydi.
        # Filial/guruh tanlanganda status sonlari ham shunga mos o'zgaradi.
        qs = self.get_queryset()
        branch = request.query_params.get("branch")
        if branch:
            qs = qs.filter(branch=branch)
        group = request.query_params.get("group")
        if group:
            qs = qs.filter(group=group)
        counts = {
            s.value: qs.filter(status=s.value).count() for s in StudentStatus
        }
        from apps.payments.services import get_student_debts
        debtor_ids = set(get_student_debts().keys())

        return Response({
            "total": qs.count(),
            "by_status": counts,
            "debtors": qs.filter(id__in=debtor_ids).count(),
        })

    @action(detail=True, methods=["get"], url_path="debt-attended-preview")
    def debt_attended_preview(self, request, pk=None):
        """"Kelgan darslar uchun hisoblash" — oldindan ko'rish (saqlamaydi)."""
        from apps.payments.services import preview_attended_debt
        data = preview_attended_debt(self.get_object())
        return Response({k: (float(v) if hasattr(v, "__float__") else v) for k, v in data.items()})

    @action(detail=True, methods=["post"], url_path="debt-attended-apply")
    def debt_attended_apply(self, request, pk=None):
        """Qatnashilgan darslar bo'yicha qayta hisoblashni joriy davr uchun saqlaydi."""
        from apps.payments.services import apply_attended_adjustment
        data = apply_attended_adjustment(
            self.get_object(), request.user, reason=request.data.get("reason", "")
        )
        return Response({k: (float(v) if hasattr(v, "__float__") else v) for k, v in data.items()})

    @action(detail=True, methods=["post"], url_path="debt-adjust-revert")
    def debt_adjust_revert(self, request, pk=None):
        """"Dastlabki hisob-kitobni tiklash" — faqat joriy davr tuzatishini bekor qiladi."""
        from apps.payments.services import revert_current_adjustment
        data = revert_current_adjustment(self.get_object(), request.user)
        return Response({k: (float(v) if hasattr(v, "__float__") else v) for k, v in data.items()})

    @action(detail=True, methods=["get"], url_path="debt-adjustments")
    def debt_adjustments(self, request, pk=None):
        """Qarzdorlik tuzatishlari tarixi (kim, qachon, eski/yangi summa, sabab, davr)."""
        from apps.payments.services import get_adjustment_history
        return Response(get_adjustment_history(self.get_object()))

    @action(detail=True, methods=["get"])
    def debt(self, request, pk=None):
        from apps.payments.services import calculate_student_debt
        from apps.payments.models import Payment
        student = self.get_object()
        data = calculate_student_debt(student)

        recent_payments = (
            Payment.objects.filter(student=student)
            .order_by("-payment_date", "-created_at")[:10]
            .values(
                "id", "amount", "payment_month", "payment_year",
                "payment_date", "method", "status", "receipt_number", "comment",
            )
        )

        # Guruh, ustoz va jadval ma'lumoti (qaysi kuni qaysi ustozga keladi)
        group_info = None
        group = student.group
        if group:
            teacher = group.teacher
            assistant = group.assistant_teacher
            group_info = {
                "id": group.id,
                "name": group.name,
                "branch_name": group.branch.name if group.branch else None,
                "room": group.room,
                "teacher": {
                    "name": teacher.full_name,
                    "phone": teacher.phone,
                } if teacher else None,
                "assistant": {
                    "name": assistant.full_name,
                    "phone": assistant.phone,
                } if assistant else None,
                "schedules": [
                    {
                        "weekday_display": s.get_weekday_display(),
                        "start_time": s.start_time.strftime("%H:%M"),
                        "end_time": s.end_time.strftime("%H:%M"),
                        "room": s.room,
                        "teacher_name": teacher.full_name if teacher else None,
                    }
                    for s in group.schedules.all().order_by("weekday", "start_time")
                ],
            }

        return Response({
            **{k: float(v) if hasattr(v, "__float__") else v for k, v in data.items()},
            "group_info": group_info,
            "recent_payments": [
                {
                    **p,
                    "amount": float(p["amount"]),
                    "method_display": dict(Payment._meta.get_field("method").choices).get(p["method"], p["method"]),
                    "status_display": dict(Payment._meta.get_field("status").choices).get(p["status"], p["status"]),
                }
                for p in recent_payments
            ],
        })
