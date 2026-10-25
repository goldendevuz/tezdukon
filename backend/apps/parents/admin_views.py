"""Parent admin viewset (admin boshqaruvi uchun)."""

from datetime import date

from django.db.models import Count, Q
from rest_framework import viewsets, filters
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common.permissions import IsAdmin
from apps.parents.models import Parent
from apps.parents.serializers import ParentSerializer


class ParentAdminViewSet(viewsets.ModelViewSet):
    queryset = Parent.objects.prefetch_related("children").order_by("full_name")
    serializer_class = ParentSerializer
    permission_classes = [IsAdmin]
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["full_name", "phone", "secondary_phone"]
    ordering_fields = ["full_name", "created_at"]

    @action(detail=True, methods=["post"], url_path="create-account")
    def create_account(self, request, pk=None):
        """§17.5 — ota-onaga kirish akkaunti yaratadi (login: telefon)."""
        from rest_framework.exceptions import ValidationError

        from apps.parents.services import ParentAccountError, create_parent_account

        parent = self.get_object()
        try:
            user, created, raw_password = create_parent_account(parent)
        except ParentAccountError as e:
            raise ValidationError(str(e))

        return Response({
            "created": created,
            "user_id": user.id,
            "login_phone": user.phone,
            # Parol faqat bir marta, yaratilgan paytda qaytariladi
            "temporary_password": raw_password,
            "message": (
                "Akkaunt yaratildi. Parolni ota-onaga xavfsiz yetkazing."
                if created else "Mavjud akkaunt profilga bog'landi."
            ),
        })

    @action(detail=True, methods=["get"], url_path="profile")
    def profile(self, request, pk=None):
        """
        §8.1 Ota-ona profili: umumiy ma'lumot + farzandlari + balans.
        Har bir farzand uchun guruh, tarbiyachi, qarz va bu oygi davomat.
        """
        from apps.attendance.models import Attendance, PRESENT_STATUSES
        from apps.payments.services import get_student_debts

        parent = self.get_object()
        today = date.today()
        debts = get_student_debts()

        children = parent.children.select_related(
            "group", "group__teacher", "branch"
        ).order_by("last_name", "first_name")
        child_ids = [c.id for c in children]

        # Bu oygi davomat — bitta so'rovda
        att = {
            r["student_id"]: r
            for r in Attendance.objects.filter(
                student_id__in=child_ids,
                lesson_date__year=today.year,
                lesson_date__month=today.month,
            )
            .values("student_id")
            .annotate(
                total=Count("id"),
                present=Count(
                    "id",
                    filter=Q(status__in=PRESENT_STATUSES),
                ),
            )
        }

        children_data = []
        total_debt = 0.0
        for c in children:
            debt = float(debts.get(c.id, 0))
            total_debt += debt
            a = att.get(c.id, {})
            total = a.get("total") or 0
            present = a.get("present") or 0
            children_data.append({
                "id": c.id,
                "full_name": c.full_name,
                "status": c.status,
                "status_display": c.get_status_display(),
                "birth_date": c.birth_date,
                "group_id": c.group_id,
                "group_name": c.group.name if c.group else None,
                "branch_name": c.branch.name if c.branch else None,
                "teacher_name": c.group.teacher.full_name if (c.group and c.group.teacher) else None,
                "debt": debt,
                "attendance_rate": round(present / total * 100) if total else None,
                "attendance_total": total,
            })

        return Response({
            "parent": {
                "id": parent.id,
                "full_name": parent.full_name,
                "phone": parent.phone,
                "secondary_phone": parent.secondary_phone,
                "address": getattr(parent, "address", ""),
                "telegram_username": parent.telegram_username,
                "has_telegram": bool(parent.telegram_chat_id),
                # §17.5 — kirish akkaunti bormi
                "has_account": bool(parent.user_id),
                "is_active": parent.is_active,
                "notify_attendance": parent.notify_attendance,
                "notify_payment": parent.notify_payment,
                "notify_debt": parent.notify_debt,
            },
            "children": children_data,
            "totals": {
                "children_count": len(children_data),
                "total_debt": total_debt,
            },
        })
