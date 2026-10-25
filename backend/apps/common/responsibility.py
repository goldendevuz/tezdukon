"""Mas'ullik tarixi servislari — tayinlash, yakunlash, tarixiy atribut."""

from datetime import date, timedelta

from django.db import transaction
from rest_framework.exceptions import ValidationError

from apps.common.models import ROLE_SPEC, ResponsibilityAssignment, ResponsibilityRole


def _spec(role: str):
    try:
        return ROLE_SPEC[ResponsibilityRole(role)]
    except (ValueError, KeyError):
        raise ValidationError({"role": f"Noma'lum mas'ullik roli: {role}"})


def _subject_filter(role: str, subject) -> dict:
    """Rolga mos subyekt maydoni bo'yicha filtr."""
    subject_field, _, _ = _spec(role)
    return {"role": role, subject_field: subject}


def get_history(role: str, subject):
    """Berilgan obyekt uchun mas'ullik tarixi (yangi -> eski)."""
    return (
        ResponsibilityAssignment.objects.filter(**_subject_filter(role, subject))
        .select_related("user", "parent", "created_by", "ended_by")
        .order_by("-start_date", "-created_at")
    )


def get_subject_history(subject, roles=None):
    """Bitta obyektning barcha rollari bo'yicha tarixi (bola profili tabi uchun)."""
    from apps.branches.models import Branch
    from apps.groups.models import Group
    from apps.students.models import Student

    if isinstance(subject, Student):
        field, allowed = "student", [ResponsibilityRole.STUDENT_PARENT]
    elif isinstance(subject, Group):
        field, allowed = "group", [
            ResponsibilityRole.GROUP_TEACHER,
            ResponsibilityRole.GROUP_ASSISTANT,
        ]
    elif isinstance(subject, Branch):
        field, allowed = "branch", [ResponsibilityRole.BRANCH_MANAGER]
    else:
        raise ValidationError("Mas'ullik tarixi bu obyekt turi uchun qo'llab-quvvatlanmaydi.")

    qs = ResponsibilityAssignment.objects.filter(**{field: subject, "role__in": allowed})
    if roles:
        qs = qs.filter(role__in=roles)
    return qs.select_related("user", "parent", "created_by", "ended_by").order_by(
        "-start_date", "-created_at"
    )


def responsible_at(role: str, subject, on_date: date):
    """
    Berilgan sanada kim mas'ul bo'lgan — hisobot/to'lov/davomatni tarixiy
    nisbatlash uchun. Topilmasa None.
    """
    from django.db.models import Q

    rec = (
        ResponsibilityAssignment.objects.filter(**_subject_filter(role, subject))
        .filter(start_date__lte=on_date)
        .filter(Q(end_date__isnull=True) | Q(end_date__gte=on_date))
        .select_related("user", "parent")
        .order_by("-start_date")
        .first()
    )
    return rec.person if rec else None


def check_conflicts(role: str, subject, start_date: date, exclude_id=None) -> dict:
    """
    Tayinlashdan oldingi tekshiruv — UI ogohlantirishlari uchun.
    Xato ko'tarmaydi, faqat holatni qaytaradi.
    """
    from django.db.models import Q

    qs = ResponsibilityAssignment.objects.filter(**_subject_filter(role, subject))
    if exclude_id:
        qs = qs.exclude(id=exclude_id)

    current = qs.filter(end_date__isnull=True).order_by("-start_date").first()
    # start_date dan keyin tugagan yoki hali davom etayotgan davrlar — kesishish
    overlapping = qs.filter(Q(end_date__isnull=True) | Q(end_date__gte=start_date)).filter(
        start_date__lte=start_date
    )

    return {
        "is_past": start_date < date.today(),
        "current": (
            {
                "id": current.id,
                "person_name": current.person_name,
                "start_date": current.start_date.isoformat(),
            }
            if current
            else None
        ),
        # Joriy davr boshlanishidan oldingi sana — tarixni buzadi
        "starts_before_current": bool(current and start_date <= current.start_date),
        "overlaps": overlapping.exclude(id=current.id if current else 0).exists(),
    }


@transaction.atomic
def assign_responsibility(*, role: str, subject, person, start_date: date, actor=None, reason: str = ""):
    """
    Yangi mas'ulni tayinlaydi:
      1. Kesishishni tekshiradi (yangi sana joriy davr boshlanishidan keyin bo'lishi shart)
      2. Avvalgi ochiq davrni start_date - 1 kun bilan yopadi
      3. Yangi davrni ochadi
      4. Subyektdagi joriy FK ni yangilaydi
      5. Audit yozadi
    """
    from apps.audit.services import log_action

    subject_field, person_field, live_field = _spec(role)

    if person is None:
        raise ValidationError({"person": "Mas'ul shaxs tanlanmagan."})
    if start_date is None:
        raise ValidationError({"start_date": "Boshlanish sanasi kiritilmagan."})

    qs = ResponsibilityAssignment.objects.select_for_update().filter(
        **_subject_filter(role, subject)
    )
    current = qs.filter(end_date__isnull=True).order_by("-start_date").first()

    if current:
        if start_date <= current.start_date:
            raise ValidationError({
                "start_date": (
                    f"Boshlanish sanasi joriy mas'ul davri boshlanishidan "
                    f"({current.start_date}) keyin bo'lishi kerak."
                )
            })
        if current.person == person:
            raise ValidationError({
                "person": f"{current.person_name} allaqachon shu rolda mas'ul."
            })

    # Boshqa (yopilgan) davrlar bilan kesishmasin
    later = qs.filter(start_date__gte=start_date).first()
    if later:
        raise ValidationError({
            "start_date": (
                f"Bu sanadan keyin allaqachon mas'ullik davri mavjud "
                f"({later.start_date} — {later.person_name})."
            )
        })

    if current:
        current.end_date = start_date - timedelta(days=1)
        current.ended_by = actor
        current.end_reason = reason or "Yangi mas'ul tayinlandi"
        current.save(update_fields=["end_date", "ended_by", "end_reason", "updated_at"])

    new = ResponsibilityAssignment.objects.create(
        role=role,
        **{subject_field: subject, person_field: person},
        start_date=start_date,
        reason=reason,
        created_by=actor,
    )

    # Subyektdagi joriy mas'ul maydonini sinxronlaymiz
    if live_field:
        setattr(subject, live_field, person)
        subject.save(update_fields=[live_field])

    log_action(
        user=actor,
        action="RESPONSIBILITY_ASSIGN",
        obj=subject,
        before_data={"person": current.person_name} if current else None,
        after_data={"person": new.person_name, "start_date": start_date.isoformat()},
        extra={"role": role, "reason": reason, "assignment_id": new.id},
    )
    return new


@transaction.atomic
def end_responsibility(*, assignment: ResponsibilityAssignment, end_date: date, actor=None, reason: str = ""):
    """Mas'ullik davrini yakunlaydi (o'chirmasdan)."""
    if assignment.end_date is not None:
        raise ValidationError({"end_date": "Bu davr allaqachon yakunlangan."})
    if end_date < assignment.start_date:
        raise ValidationError({
            "end_date": f"Yakunlanish sanasi boshlanish sanasidan ({assignment.start_date}) oldin bo'la olmaydi."
        })

    from apps.audit.services import log_action

    assignment.end_date = end_date
    assignment.ended_by = actor
    assignment.end_reason = reason
    assignment.save(update_fields=["end_date", "ended_by", "end_reason", "updated_at"])

    _, _, live_field = _spec(assignment.role)
    subject = assignment.subject
    if live_field and subject and getattr(subject, live_field, None) == assignment.person:
        setattr(subject, live_field, None)
        subject.save(update_fields=[live_field])

    log_action(
        user=actor,
        action="RESPONSIBILITY_END",
        obj=subject,
        before_data={"person": assignment.person_name},
        after_data={"end_date": end_date.isoformat()},
        extra={"role": assignment.role, "reason": reason, "assignment_id": assignment.id},
    )
    return assignment


def serialize(a: ResponsibilityAssignment) -> dict:
    return {
        "id": a.id,
        "role": a.role,
        "role_display": a.get_role_display(),
        "person_name": a.person_name,
        "person_phone": getattr(a.person, "phone", None) if a.person else None,
        "start_date": a.start_date.isoformat(),
        "end_date": a.end_date.isoformat() if a.end_date else None,
        "is_active": a.is_active,
        "reason": a.reason,
        "end_reason": a.end_reason,
        "created_by_name": a.created_by.full_name if a.created_by else None,
        "ended_by_name": a.ended_by.full_name if a.ended_by else None,
        "created_at": a.created_at.isoformat(),
    }


def backfill_from_current_state(actor=None) -> int:
    """
    Mavjud tayinlashlar uchun boshlang'ich mas'ullik davrlarini yaratadi
    (tarix bo'sh bo'lgan obyektlar uchun bir marta ishlatiladi).
    """
    from apps.groups.models import Group
    from apps.students.models import Student

    created = 0
    for group in Group.objects.select_related("teacher", "assistant_teacher"):
        base = group.start_date or (group.created_at.date() if group.created_at else date.today())
        for role, field in (
            (ResponsibilityRole.GROUP_TEACHER, "teacher"),
            (ResponsibilityRole.GROUP_ASSISTANT, "assistant_teacher"),
        ):
            person = getattr(group, field, None)
            if not person:
                continue
            if ResponsibilityAssignment.objects.filter(role=role, group=group).exists():
                continue
            ResponsibilityAssignment.objects.create(
                role=role, group=group, user=person, start_date=base,
                reason="Boshlang'ich holat (avtomatik)", created_by=actor,
            )
            created += 1

    for student in Student.objects.select_related("parent"):
        if not student.parent:
            continue
        if ResponsibilityAssignment.objects.filter(
            role=ResponsibilityRole.STUDENT_PARENT, student=student
        ).exists():
            continue
        ResponsibilityAssignment.objects.create(
            role=ResponsibilityRole.STUDENT_PARENT, student=student, parent=student.parent,
            start_date=student.enrollment_date or date.today(),
            reason="Boshlang'ich holat (avtomatik)", created_by=actor,
        )
        created += 1

    return created
