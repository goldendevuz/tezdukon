from datetime import date

from django.db.models import Count, Q, Sum
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.branches.models import Branch
from apps.branches.serializers import BranchSerializer
from apps.common.permissions import IsBranchAdmin


class BranchViewSet(viewsets.ModelViewSet):
    queryset = Branch.objects.select_related("manager").order_by("name")
    serializer_class = BranchSerializer
    permission_classes = [IsBranchAdmin]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ["status"]
    search_fields = ["name", "address", "phone"]

    def get_queryset(self):
        # §2.2 Faqat foydalanuvchi tashkilotining filiallari
        from apps.common.tenancy import scope_to_tenant

        return scope_to_tenant(
            super().get_queryset(), self.request.user, org_path="organization",
        )

    def perform_create(self, serializer):
        # §2.2 Tarif limitini tekshiramiz
        from apps.organizations.models import Organization
        from apps.organizations.services import check_branch_limit

        org_id = getattr(self.request.user, "organization_id", None)
        if org_id:
            check_branch_limit(Organization.objects.filter(id=org_id).first())
        serializer.save(organization_id=org_id)

    @action(detail=False, methods=["get"])
    def stats(self, request):
        """
        Har bir filial uchun to'liq statistika va reyting.
        Reyting = to'ldirilganlik + foydalilik + o'quvchi ushlab qolish.
        Natija reyting bo'yicha kamayish tartibida saralanadi.
        """
        from apps.students.models import Student, StudentStatus
        from apps.payments.models import Payment, PaymentStatus
        from apps.payments.services import get_branch_debts
        from apps.expenses.models import Expense, ExpenseStatus

        today = date.today()
        y, m = today.year, today.month

        branches = list(self.get_queryset())

        # Filial bo'yicha qarzdorlik
        branch_debts = get_branch_debts()

        # O'quvchilar — filial bo'yicha guruhlangan
        students = {
            r["branch"]: r
            for r in Student.objects.values("branch").annotate(
                active=Count("id", filter=Q(status=StudentStatus.ACTIVE)),
                paused=Count("id", filter=Q(status=StudentStatus.PAUSED)),
                left=Count("id", filter=Q(status=StudentStatus.LEFT)),
                total=Count("id"),
            )
        }

        # To'lovlar (tushum)
        payments = {
            r["branch"]: r
            for r in Payment.objects.values("branch").annotate(
                confirmed=Sum("amount", filter=Q(status=PaymentStatus.CONFIRMED)),
                refunded=Sum("amount", filter=Q(status=PaymentStatus.REFUNDED)),
                confirmed_month=Sum(
                    "amount",
                    filter=Q(
                        status=PaymentStatus.CONFIRMED,
                        payment_date__year=y,
                        payment_date__month=m,
                    ),
                ),
            )
        }

        # Xarajatlar
        expenses = {
            r["branch"]: r
            for r in Expense.objects.filter(
                status__in=[ExpenseStatus.PAID, ExpenseStatus.APPROVED]
            )
            .values("branch")
            .annotate(
                total=Sum("amount"),
                month=Sum("amount", filter=Q(date__year=y, date__month=m)),
            )
        }

        result = []
        for b in branches:
            s = students.get(b.id, {})
            p = payments.get(b.id, {})
            e = expenses.get(b.id, {})

            active = s.get("active") or 0
            paused = s.get("paused") or 0
            left = s.get("left") or 0
            total_students = s.get("total") or 0

            income_total = float((p.get("confirmed") or 0) - (p.get("refunded") or 0))
            income_month = float(p.get("confirmed_month") or 0)
            expense_total = float(e.get("total") or 0)
            expense_month = float(e.get("month") or 0)
            rent = float(b.rent_amount or 0)

            net_profit = income_total - expense_total
            net_month = income_month - expense_month - rent
            debt = float(branch_debts.get(b.id, 0))

            # Metrikalar (0-100)
            if b.capacity:
                utilization = min(100, round(active / b.capacity * 100))
            else:
                utilization = 100 if active else 0
            retention = round(active / (active + left) * 100) if (active + left) else 100
            margin = round(net_profit / income_total * 100) if income_total > 0 else 0
            margin = max(0, min(100, margin))

            rating = round(0.35 * utilization + 0.35 * margin + 0.30 * retention)

            result.append({
                "id": b.id,
                "name": b.name,
                "address": b.address,
                "phone": b.phone,
                "status": b.status,
                "capacity": b.capacity,
                "rent_amount": rent,
                "working_hours": b.working_hours,
                "opening_date": b.opening_date,
                "description": b.description,
                "manager": b.manager_id,
                "manager_name": b.manager.full_name if b.manager else None,
                # O'quvchilar
                "student_count": active,
                "student_paused": paused,
                "student_left": left,
                "student_total": total_students,
                "utilization": utilization,
                "retention": retention,
                # Moliya
                "income_total": income_total,
                "income_month": income_month,
                "expense_total": expense_total,
                "expense_month": expense_month,
                "net_profit": net_profit,
                "net_month": net_month,
                "debt": debt,
                # Reyting
                "rating": rating,
            })

        result.sort(key=lambda x: x["rating"], reverse=True)
        for i, r in enumerate(result):
            r["rank"] = i + 1

        return Response(result)
