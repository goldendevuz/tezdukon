"""Dashboard va Report views."""

from datetime import date

from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.permissions import IsBranchAdmin, IsOwnerOrSuperAdmin, IsAdmin
from apps.users.models import UserRole


class OwnerDashboardView(APIView):
    permission_classes = [IsOwnerOrSuperAdmin]

    def get(self, request):
        from apps.reports.services import get_owner_dashboard
        data = get_owner_dashboard()
        return Response(data)


class OwnerBusinessHealthView(APIView):
    permission_classes = [IsOwnerOrSuperAdmin]

    def get(self, request):
        from apps.reports.services import get_owner_dashboard
        data = get_owner_dashboard()
        return Response(data)


class OwnerAnalyticsView(APIView):
    permission_classes = [IsOwnerOrSuperAdmin]

    def get(self, request):
        from apps.reports.services import get_owner_analytics
        from datetime import datetime
        from django.core.cache import cache

        branch = request.query_params.get("branch")
        months = request.query_params.get("months", 12)
        df = request.query_params.get("from")
        dt = request.query_params.get("to")

        def parse(d):
            try:
                return datetime.strptime(d, "%Y-%m-%d").date()
            except (ValueError, TypeError):
                return None

        date_from, date_to = parse(df), parse(dt)
        bid = int(branch) if branch else None

        # 3-daraja: keshlash (2 daqiqa) — og'ir hisob-kitobni tejaydi. Kesh xato bersa jimgina o'tadi.
        cache_key = f"owner-analytics:{bid}:{months}:{df}:{dt}"
        try:
            cached = cache.get(cache_key)
        except Exception:
            cached = None
        if cached is not None:
            return Response(cached)

        data = get_owner_analytics(branch_id=bid, months=months, date_from=date_from, date_to=date_to)
        try:
            cache.set(cache_key, data, 120)
        except Exception:
            pass
        return Response(data)


class BranchComparisonView(APIView):
    permission_classes = [IsOwnerOrSuperAdmin]

    def get(self, request):
        from apps.branches.models import Branch, BranchStatus
        from apps.payments.services import get_branch_cashbox
        from apps.students.models import Student, StudentStatus
        from apps.groups.models import Group, GroupStatus
        from apps.payments.models import Payment, PaymentStatus
        from django.db.models import Sum

        today = date.today()
        branches = Branch.objects.filter(status=BranchStatus.ACTIVE)

        comparison = []
        for branch in branches:
            cashbox = get_branch_cashbox(branch.id, today.year, today.month)
            active_students = Student.objects.filter(branch=branch, status=StudentStatus.ACTIVE).count()
            trial_students = Student.objects.filter(branch=branch, status=StudentStatus.TRIAL).count()
            active_groups = Group.objects.filter(branch=branch, status=GroupStatus.ACTIVE).count()
            total_debt = (
                Payment.objects.filter(
                    branch=branch,
                    status=PaymentStatus.PENDING,
                ).aggregate(s=Sum("amount"))["s"] or 0
            )
            comparison.append({
                "id": branch.id,
                "name": branch.name,
                "active_students": active_students,
                "trial_students": trial_students,
                "active_groups": active_groups,
                "total_debt": float(total_debt),
                **cashbox,
            })

        comparison.sort(key=lambda x: x["net_profit"], reverse=True)
        return Response(comparison)


class OwnerKPIView(APIView):
    permission_classes = [IsOwnerOrSuperAdmin]

    def get(self, request):
        from apps.kpi.models import KPIRecord
        from django.db.models import Avg, Sum
        import datetime

        today = datetime.date.today()
        month = int(request.query_params.get("month", today.month))
        year = int(request.query_params.get("year", today.year))

        kpi_summary = (
            KPIRecord.objects.filter(period_month=month, period_year=year)
            .select_related("employee__user")
            .order_by("-score")[:50]
        )

        data = [
            {
                "employee": r.employee.user.full_name,
                "metric": r.metric_name,
                "score": float(r.score),
                "actual": float(r.actual_value),
                "target": float(r.target_value),
                "bonus": float(r.calculated_amount),
            }
            for r in kpi_summary
        ]

        return Response(data)


class AdminDashboardView(APIView):
    permission_classes = [IsAdmin]

    def get(self, request):
        user = request.user
        from apps.reports.services import get_branch_dashboard, get_owner_dashboard

        if user.has_full_access:
            data = get_owner_dashboard()
        else:
            branch_id = user.branch_id
            if not branch_id:
                return Response({"detail": "Filial tayinlanmagan"}, status=400)
            data = get_branch_dashboard(branch_id)

        return Response(data)


class DailyReportView(APIView):
    permission_classes = [IsAdmin]

    def get(self, request):
        from apps.reports.services import get_daily_report

        branch_id = request.query_params.get("branch_id") or request.user.branch_id
        report_date_str = request.query_params.get("date", str(date.today()))

        try:
            report_date = date.fromisoformat(report_date_str)
        except ValueError:
            return Response({"detail": "Noto'g'ri sana formati"}, status=400)

        if not branch_id:
            return Response({"detail": "branch_id kerak"}, status=400)

        data = get_daily_report(int(branch_id), report_date)
        return Response(data)


class MonthlyReportView(APIView):
    permission_classes = [IsAdmin]

    def get(self, request):
        from apps.reports.services import get_monthly_report

        today = date.today()
        branch_id = request.query_params.get("branch_id") or request.user.branch_id
        year = int(request.query_params.get("year", today.year))
        month = int(request.query_params.get("month", today.month))

        if not branch_id:
            return Response({"detail": "branch_id kerak"}, status=400)

        data = get_monthly_report(int(branch_id), year, month)
        return Response(data)


class CashboxView(APIView):
    permission_classes = [IsAdmin]

    def get(self, request):
        from apps.payments.services import get_branch_cashbox

        today = date.today()
        branch_id = request.query_params.get("branch_id") or request.user.branch_id
        year = int(request.query_params.get("year", today.year))
        month = int(request.query_params.get("month", today.month))

        if not branch_id:
            return Response({"detail": "branch_id kerak"}, status=400)

        data = get_branch_cashbox(int(branch_id), year, month)
        return Response(data)


class DebtorsView(APIView):
    permission_classes = [IsAdmin]

    def get(self, request):
        from apps.payments.services import calculate_student_debt, get_debtors_queryset
        from apps.students.serializers import StudentListSerializer

        user = request.user
        branch_id = None
        if user.role == UserRole.BRANCH_ADMIN:
            branch_id = user.branch_id

        students = get_debtors_queryset(branch_id)[:100]  # Limit for perf

        result = []
        for student in students:
            debt_info = calculate_student_debt(student)
            if debt_info["debt"] > 0:
                result.append({
                    "student_id": student.id,
                    "student_name": student.full_name,
                    "parent_name": student.parent.full_name if student.parent else None,
                    "parent_phone": student.parent.phone if student.parent else None,
                    "group_name": student.group.name if student.group else None,
                    "branch_name": student.branch.name if student.branch else None,
                    "debt": float(debt_info["debt"]),
                    "months": debt_info["months_calculated"],
                })

        result.sort(key=lambda x: x["debt"], reverse=True)
        return Response(result)


# ─────────────────────────────────────────────────────────────
# §20 Hisobotlar katalogi + eksport
# ─────────────────────────────────────────────────────────────


class ReportCatalogView(APIView):
    """§20 Mavjud hisobotlar ro'yxati."""

    permission_classes = [IsAdmin]

    def get(self, request):
        from apps.reports.catalog import get_catalog

        return Response({"reports": get_catalog()})


def _resolve_branch(request):
    """Filial xodimi faqat o'z filialini ko'radi."""
    user = request.user
    if user.role == UserRole.BRANCH_ADMIN:
        return user.branch_id
    b = request.query_params.get("branch")
    return int(b) if b else None


class ReportDataView(APIView):
    """§20 Hisobot ma'lumotini JSON ko'rinishida qaytaradi."""

    permission_classes = [IsAdmin]

    def get(self, request):
        from apps.reports.catalog import generate_report

        report_type = request.query_params.get("type")
        if not report_type:
            return Response({"detail": "type parametri kerak."}, status=400)

        from apps.common.tenancy import org_branch_ids
        params = {k: v for k, v in request.query_params.items() if k not in ("type", "branch")}
        data = generate_report(
            report_type, branch_id=_resolve_branch(request),
            org_branch_ids=org_branch_ids(request.user), **params,
        )
        return Response(data)


class ReportExportView(APIView):
    """§20.4 CSV eksport — download link sifatida stream qiladi."""

    permission_classes = [IsAdmin]

    def get(self, request):
        import csv

        from django.http import StreamingHttpResponse

        from apps.audit.services import log_action
        from apps.reports.catalog import generate_report

        report_type = request.query_params.get("type")
        if not report_type:
            return Response({"detail": "type parametri kerak."}, status=400)

        from apps.common.tenancy import org_branch_ids
        params = {k: v for k, v in request.query_params.items() if k not in ("type", "branch", "format")}
        data = generate_report(
            report_type, branch_id=_resolve_branch(request),
            org_branch_ids=org_branch_ids(request.user), **params,
        )

        columns = data["columns"]
        rows = data["rows"]

        class Echo:
            def write(self, value):
                return value

        writer = csv.writer(Echo())

        def stream():
            # BOM — Excel'da kirill/lotin to'g'ri ochilishi uchun
            yield "﻿"
            yield writer.writerow(columns)
            for row in rows:
                yield writer.writerow([row.get(c, "") for c in columns])
            if data.get("summary"):
                yield writer.writerow([])
                for k, v in data["summary"].items():
                    yield writer.writerow([k, v])

        log_action(
            user=request.user, action="REPORT_EXPORTED",
            after_data={"type": report_type, "rows": len(rows)},
        )

        filename = f"{report_type}_{date.today().isoformat()}.csv"
        response = StreamingHttpResponse(stream(), content_type="text/csv; charset=utf-8")
        response["Content-Disposition"] = f'attachment; filename="{filename}"'
        return response
