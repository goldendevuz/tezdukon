"""
§13 Qabul CRM voronkasi servislari.

- `change_status` — bosqichni o'zgartiradi, tarixga yozadi, yo'qotish sababini talab qiladi.
- `convert_lead` (§13.4) — bir amalda ota-ona + bola + enrollment + boshlang'ich
  invoice yaratadi va guruhga biriktiradi. Dublikatlar tekshiriladi.
- `get_funnel_stats` — voronka statistikasi va konversiya foizi.
"""

import logging
from datetime import date

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.audit.services import log_action
from apps.leads.models import (
    FINAL_STATUSES,
    FUNNEL_STAGES,
    LOST_STATUSES,
    Lead,
    LeadStatus,
    LeadStatusHistory,
)

logger = logging.getLogger(__name__)


@transaction.atomic
def change_status(lead: Lead, new_status: str, user, comment: str = "", lost_reason: str = "") -> Lead:
    """Lead bosqichini o'zgartiradi va tarixga yozadi."""
    if new_status not in LeadStatus.values:
        raise ValidationError("Noma'lum status.")
    if lead.status == LeadStatus.CONVERTED:
        raise ValidationError("Qabul qilingan leadni o'zgartirib bo'lmaydi.")
    if new_status == LeadStatus.CONVERTED:
        raise ValidationError("Qabul qilish uchun 'convert' amalidan foydalaning.")
    if new_status == lead.status:
        return lead

    # Yo'qotish statusi uchun sabab majburiy
    if new_status in LOST_STATUSES and not (lost_reason.strip() or comment.strip()):
        raise ValidationError("Yo'qotish/rad etish uchun sabab ko'rsatilishi shart.")

    old_status = lead.status
    lead.status = new_status
    if new_status in LOST_STATUSES:
        lead.lost_reason = lost_reason.strip() or comment.strip()
    lead.save(update_fields=["status", "lost_reason", "updated_at"])

    LeadStatusHistory.objects.create(
        lead=lead, old_status=old_status, new_status=new_status,
        changed_by=user, comment=comment,
    )
    log_action(
        user=user, action="LEAD_STATUS_CHANGED", obj=lead,
        before_data={"status": old_status}, after_data={"status": new_status},
    )
    return lead


def _find_duplicate_student(phone: str, child_name: str, branch):
    """§13.4 Dublikat tekshiruvi — shu telefon+ism bilan bola bormi."""
    from apps.students.models import Student

    if not phone:
        return None
    qs = Student.objects.filter(parent__phone=phone)
    if branch:
        qs = qs.filter(branch=branch)
    for s in qs:
        if child_name and child_name.strip().lower() in s.full_name.lower():
            return s
    return qs.first()


@transaction.atomic
def convert_lead(
    lead: Lead,
    user,
    *,
    group_id: int | None = None,
    child_first_name: str = "",
    child_last_name: str = "",
    birth_date: date | None = None,
    create_invoice: bool = True,
    create_account: bool = False,
) -> dict:
    """
    §13.4 Qabul qilish avtomatizatsiyasi.

    Bir amalda: ota-ona profili + bola profili + enrollment (+ guruh) +
    boshlang'ich invoice + (ixtiyoriy) ota-ona akkaunti. Dublikatlar tekshiriladi.
    """
    from apps.groups.models import Group
    from apps.parents.models import Parent
    from apps.students.models import Student, StudentStatus

    if lead.status == LeadStatus.CONVERTED:
        raise ValidationError("Bu lead allaqachon qabul qilingan.")
    if lead.status in LOST_STATUSES:
        raise ValidationError("Yo'qotilgan leadni qabul qilib bo'lmaydi — avval qayta faollashtiring.")

    branch = lead.branch
    if not branch:
        raise ValidationError("Leadga filial biriktirilmagan — qabul qilib bo'lmaydi.")

    # Bola ismi: parametrdan yoki lead kartasidan
    first_name = (child_first_name or lead.child_name or lead.first_name).strip()
    last_name = (child_last_name or lead.last_name or lead.parent_name).strip()
    if not first_name:
        raise ValidationError("Bola ismi ko'rsatilishi kerak.")

    group = None
    if group_id:
        try:
            group = Group.objects.get(pk=group_id)
        except Group.DoesNotExist:
            raise ValidationError("Guruh topilmadi.")
    elif lead.interested_group_id:
        group = lead.interested_group

    # ── 1. Dublikat tekshiruvi ──
    duplicate = _find_duplicate_student(lead.phone, first_name, branch)
    if duplicate:
        raise ValidationError(
            f"Ehtimoliy dublikat: '{duplicate.full_name}' (id={duplicate.id}) shu telefon bilan "
            f"allaqachon mavjud. Avval tekshiring."
        )

    # ── 2. Ota-ona profili (mavjud bo'lsa qayta ishlatiladi) ──
    parent = Parent.objects.filter(phone=lead.phone).first()
    parent_created = False
    if not parent:
        parent = Parent.objects.create(
            full_name=lead.parent_name or f"{first_name} ota-onasi",
            phone=lead.phone,
        )
        parent_created = True

    # ── 3. Bola profili + enrollment ──
    student = Student.objects.create(
        first_name=first_name,
        last_name=last_name or first_name,
        birth_date=birth_date,
        parent=parent,
        group=group,
        branch=branch,
        enrollment_date=timezone.localdate(),
        status=StudentStatus.TRIAL if group else StudentStatus.ACTIVE,
    )

    # ── 4. Boshlang'ich invoice (§13.4) ──
    invoice = None
    if create_invoice and group:
        try:
            from apps.billing.services import generate_invoice

            today = timezone.localdate()
            invoice = generate_invoice(student, today.year, today.month, user=user)
        except Exception as e:  # noqa: BLE001
            logger.warning("Konvertatsiyada invoice yaratilmadi: %s", e)

    # ── 5. Ota-ona akkaunti (ixtiyoriy) ──
    temp_password = None
    if create_account:
        try:
            from apps.parents.services import create_parent_account

            _, _, temp_password = create_parent_account(parent)
        except Exception as e:  # noqa: BLE001
            logger.warning("Konvertatsiyada akkaunt yaratilmadi: %s", e)

    # ── 6. Leadni yopish ──
    old_status = lead.status
    lead.status = LeadStatus.CONVERTED
    lead.converted_at = timezone.now()
    lead.converted_student = student
    lead.converted_parent = parent
    lead.save(update_fields=["status", "converted_at", "converted_student", "converted_parent", "updated_at"])

    LeadStatusHistory.objects.create(
        lead=lead, old_status=old_status, new_status=LeadStatus.CONVERTED,
        changed_by=user, comment="Avtomatik qabul qilish",
    )
    log_action(
        user=user, action="LEAD_CONVERTED", obj=lead,
        after_data={"student_id": student.id, "parent_id": parent.id, "invoice": invoice.id if invoice else None},
    )

    return {
        "student_id": student.id,
        "student_name": student.full_name,
        "parent_id": parent.id,
        "parent_created": parent_created,
        "group_id": group.id if group else None,
        "invoice_id": invoice.id if invoice else None,
        "invoice_number": invoice.number if invoice else None,
        "temp_password": temp_password,
    }


def get_funnel_stats(
    branch_id: int | None = None, days: int = 90, org_branch_ids: list | None = None,
) -> dict:
    """§13 Voronka statistikasi — bosqich bo'yicha sonlar va konversiya foizi.

    §2.2: `org_branch_ids` berilsa — tashkilot filiallari bilan cheklanadi.
    """
    from django.db.models import Count

    since = timezone.localdate() - timezone.timedelta(days=days)
    qs = Lead.objects.filter(created_at__date__gte=since)
    if branch_id:
        qs = qs.filter(branch_id=branch_id)
    elif org_branch_ids is not None:
        qs = qs.filter(branch_id__in=org_branch_ids)

    counts = dict(
        qs.values_list("status").annotate(n=Count("id")).values_list("status", "n")
    )
    total = sum(counts.values())
    converted = counts.get(LeadStatus.CONVERTED, 0)
    lost = sum(counts.get(s, 0) for s in LOST_STATUSES)
    active = total - converted - lost - counts.get(LeadStatus.ARCHIVED, 0)

    labels = dict(LeadStatus.choices)
    stages = [
        {"status": s, "label": labels[s], "count": counts.get(s, 0)}
        for s in FUNNEL_STAGES
    ]
    lost_breakdown = [
        {"status": s, "label": labels[s], "count": counts.get(s, 0)}
        for s in LOST_STATUSES
        if counts.get(s, 0) > 0
    ]

    return {
        "period_days": days,
        "total": total,
        "active": active,
        "converted": converted,
        "lost": lost,
        "conversion_rate": round(converted / total * 100, 1) if total else 0.0,
        "stages": stages,
        "lost_breakdown": lost_breakdown,
    }
