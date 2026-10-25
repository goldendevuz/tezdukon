"""Umumiy ViewSet mixinlari."""

from datetime import date, datetime

from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response


def _parse_date(value, field: str) -> date:
    if not value:
        raise ValidationError({field: "Sana kiritilmagan."})
    if isinstance(value, date):
        return value
    try:
        return datetime.strptime(str(value)[:10], "%Y-%m-%d").date()
    except ValueError:
        raise ValidationError({field: "Sana formati noto'g'ri (YYYY-MM-DD)."})


class ResponsibilityMixin:
    """
    Mas'ullik tarixi endpointlari. ViewSet `responsibility_roles` ro'yxatini
    e'lon qiladi, `resolve_responsible_person(role, person_id)` esa rolga mos
    shaxsni qaytaradi.
    """

    responsibility_roles: tuple = ()

    def resolve_responsible_person(self, role: str, person_id):
        from apps.common.models import ROLE_SPEC, ResponsibilityRole

        _, person_field, _ = ROLE_SPEC[ResponsibilityRole(role)]
        if person_field == "user":
            from apps.users.models import User

            person = User.objects.filter(id=person_id).first()
        else:
            from apps.parents.models import Parent

            person = Parent.objects.filter(id=person_id).first()
        if person is None:
            raise ValidationError({"person_id": "Mas'ul shaxs topilmadi."})
        return person

    def _check_role(self, role: str) -> str:
        if role not in self.responsibility_roles:
            raise ValidationError({"role": "Bu obyekt uchun mavjud bo'lmagan rol."})
        return role

    @action(detail=True, methods=["get"], url_path="responsibility")
    def responsibility(self, request, pk=None):
        """Mas'ullik tarixi — kim, qachondan qachongacha, kim tayinlagan."""
        from apps.common.responsibility import get_subject_history, serialize

        subject = self.get_object()
        roles = request.query_params.getlist("role") or None
        return Response([serialize(a) for a in get_subject_history(subject, roles)])

    @action(detail=True, methods=["get"], url_path="responsibility-check")
    def responsibility_check(self, request, pk=None):
        """Tayinlashdan oldingi ogohlantirishlar (o'tgan sana, kesishish)."""
        from apps.common.responsibility import check_conflicts

        role = self._check_role(request.query_params.get("role", ""))
        start = _parse_date(request.query_params.get("start_date"), "start_date")
        return Response(check_conflicts(role, self.get_object(), start))

    @action(detail=True, methods=["post"], url_path="responsibility-assign")
    def responsibility_assign(self, request, pk=None):
        """Yangi mas'ulni tayinlaydi — avvalgi davr avtomatik yopiladi."""
        from apps.common.responsibility import assign_responsibility, serialize

        role = self._check_role(request.data.get("role", ""))
        subject = self.get_object()
        person = self.resolve_responsible_person(role, request.data.get("person_id"))
        assignment = assign_responsibility(
            role=role,
            subject=subject,
            person=person,
            start_date=_parse_date(request.data.get("start_date"), "start_date"),
            actor=request.user,
            reason=request.data.get("reason", ""),
        )
        return Response(serialize(assignment), status=201)

    @action(detail=True, methods=["post"], url_path="responsibility-end")
    def responsibility_end(self, request, pk=None):
        """Joriy mas'ullik davrini yakunlaydi (yozuv o'chirilmaydi)."""
        from apps.common.models import ResponsibilityAssignment
        from apps.common.responsibility import end_responsibility, serialize

        subject = self.get_object()
        assignment = ResponsibilityAssignment.objects.filter(
            id=request.data.get("assignment_id")
        ).first()
        if assignment is None or assignment.subject != subject:
            raise ValidationError({"assignment_id": "Mas'ullik davri topilmadi."})

        end_responsibility(
            assignment=assignment,
            end_date=_parse_date(request.data.get("end_date"), "end_date"),
            actor=request.user,
            reason=request.data.get("reason", ""),
        )
        return Response(serialize(assignment))
