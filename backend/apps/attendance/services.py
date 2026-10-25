"""
Davomat (Attendance) servislari.

Qoidalar:
- Teacher faqat o'z guruhiga attendance kiritadi
- Kechikkan attendance admin warning oladi
- Parent kelmasa Telegram orqali xabardor qilinadi
- Attendance foizi annotate orqali hisoblanadi
"""

import calendar
import logging
from datetime import date, datetime, time, timedelta
from typing import Optional

from django.db import transaction
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.attendance.models import (
    ABSENT_STATUSES,
    Attendance,
    AttendanceStatus,
    PRESENT_STATUSES,
)
from apps.audit.services import log_action

logger = logging.getLogger(__name__)

# Teacher attendance kiritishi uchun ruxsat etilgan muddat (soat)
LATE_SUBMISSION_THRESHOLD_HOURS = 24

# Sabab majburiy bo'lgan statuslar (§12 — sababli kelmaganlar uchun izoh shart)
REASON_REQUIRED_STATUSES = (
    AttendanceStatus.EXCUSED,
    AttendanceStatus.LATE,
    AttendanceStatus.SICK,
    AttendanceStatus.ON_VACATION,
)

# Ketma-ket nechta "kelmadi" risk hisoblanadi
CONSECUTIVE_ABSENCE_RISK_THRESHOLD = 3

# Teacher tahrirlash huquqi rad etilganda xabarlar
EDIT_DENIED_MESSAGES = {
    "forbidden": "Bu guruh davomatini kiritish huquqingiz yo'q.",
    "locked": "Bu kun davomatini tahrirlash muddati tugagan. O'zgartirish uchun adminga murojaat qiling.",
    "future": "Kelajak kun uchun davomatni oldindan belgilab bo'lmaydi.",
    "not_started": "Dars hali boshlanmagan — davomatni dars boshlangach belgilashingiz mumkin.",
    "no_lesson": "Bu kunda guruh uchun dars jadvali topilmadi.",
}


# ─────────────────────────────────────────────────────────────
# Tahrirlash huquqi (vaqt-oynasi) — backend himoyasi
# ─────────────────────────────────────────────────────────────


def get_lesson_window(group, lesson_date: date):
    """
    Guruhning shu kundagi dars vaqt-oynasini qaytaradi.
    GroupSchedule (haftalik jadval) asosida; jadval bo'lmasa kun boshidan.
    -> (lesson_start_dt, day_end_dt) localtime-aware.
    """
    from apps.groups.models import GroupSchedule

    weekday = lesson_date.isoweekday()  # 1=Du ... 7=Ya
    sched = (
        GroupSchedule.objects.filter(group=group, weekday=weekday)
        .order_by("start_time")
        .first()
    )

    if sched:
        start_dt = timezone.make_aware(datetime.combine(lesson_date, sched.start_time))
    else:
        # Jadval yo'q — teacher o'sha kun davomida belgilashi mumkin
        start_dt = timezone.make_aware(datetime.combine(lesson_date, time(0, 0)))

    day_end = timezone.make_aware(datetime.combine(lesson_date, time(23, 59, 59)))
    return start_dt, day_end


def can_edit_attendance(user, group, lesson_date: date, attendance=None):
    """
    Foydalanuvchi shu guruh+sana davomatini tahrirlay oladimi.
    -> (allowed: bool, reason_code: str)

    Admin/Owner/SuperAdmin/BranchAdmin — har doim (correction).
    Teacher — faqat o'z guruhi, faqat bugungi kun (23:59 gacha), locked emas.
    """
    if user.has_full_access or user.is_branch_admin:
        return True, "admin"

    if user.is_teacher:
        if group.teacher_id != user.id:
            return False, "forbidden"
        if attendance is not None and attendance.is_locked:
            return False, "locked"

        today = timezone.localdate()
        if lesson_date > today:
            return False, "future"   # kelajak dars — oldindan belgilab bo'lmaydi
        if lesson_date < today:
            return False, "locked"   # o'tgan kun — muddati tugagan
        return True, "open"          # bugun — kun davomida tahrirlash mumkin

    return False, "forbidden"


def edit_denied_message(reason_code: str) -> str:
    return EDIT_DENIED_MESSAGES.get(reason_code, "Tahrirlash ruxsati yo'q.")


# ─────────────────────────────────────────────────────────────
# Oylik grid — frontend jadvali uchun tayyor format
# ─────────────────────────────────────────────────────────────


def get_group_monthly_attendance(group, year: int, month: int, user) -> dict:
    """
    Guruhning oylik davomat jadvalini frontend grid formatida qaytaradi.
    Dars kunlari GroupSchedule pattern'dan hisoblanadi.
    """
    from apps.groups.models import GroupSchedule, WeekDay
    from apps.students.models import ATTENDING_STATUSES, Student
    from apps.schedules.models import LessonInstance

    today = timezone.localdate()

    # Weekday -> jadval (display + vaqt)
    schedules = list(GroupSchedule.objects.filter(group=group).order_by("weekday", "start_time"))
    sched_by_weekday: dict[int, GroupSchedule] = {}
    for s in schedules:
        sched_by_weekday.setdefault(s.weekday, s)

    # Bekor qilingan/ko'chirilgan darslar overlay (best-effort)
    canceled_dates = set(
        LessonInstance.objects.filter(
            group=group,
            lesson_date__year=year,
            lesson_date__month=month,
            status__in=["CANCELED", "RESCHEDULED"],
        ).values_list("lesson_date", flat=True)
    )

    # Davomat allaqachon kiritilgan kunlar (jadval o'zgargan bo'lsa ham ko'rinadi)
    marked_dates = set(
        Attendance.objects.filter(
            group=group, lesson_date__year=year, lesson_date__month=month
        ).values_list("lesson_date", flat=True)
    )

    # Dars kunlari to'plami: jadval kunlari ∪ davomat kunlari
    days_in_month = calendar.monthrange(year, month)[1]
    date_set = set(marked_dates)
    for day in range(1, days_in_month + 1):
        d = date(year, month, day)
        if d.isoweekday() in sched_by_weekday:
            date_set.add(d)
    # Jadval yo'q va shu oy joriy oy bo'lsa — kamida bugun belgilash mumkin
    if not date_set and today.year == year and today.month == month:
        date_set.add(today)

    lesson_days = []
    for d in sorted(date_set):
        sched = sched_by_weekday.get(d.isoweekday())
        allowed, _code = can_edit_attendance(user, group, d)
        lesson_days.append({
            "date": d.isoformat(),
            "weekday": sched.get_weekday_display() if sched else WeekDay(d.isoweekday()).label,
            "start_time": sched.start_time.strftime("%H:%M") if sched else "",
            "end_time": sched.end_time.strftime("%H:%M") if sched else "",
            "is_today": d == today,
            "is_canceled": d in canceled_dates,
            "is_editable_for_current_user": allowed,
        })

    lesson_day_isos = [ld["date"] for ld in lesson_days]

    # O'quvchilar
    students = list(
        Student.objects.filter(group=group, status__in=ATTENDING_STATUSES).order_by("last_name", "first_name")
    )

    # Oy bo'yi davomat -> {(student_id, iso_date): record}
    att_qs = Attendance.objects.filter(
        group=group, lesson_date__year=year, lesson_date__month=month
    ).values("id", "student_id", "lesson_date", "status", "reason", "is_locked")
    att_map: dict[tuple, dict] = {}
    for a in att_qs:
        att_map[(a["student_id"], a["lesson_date"].isoformat())] = a

    students_data = []
    for st in students:
        attendance = {}
        for iso in lesson_day_isos:
            rec = att_map.get((st.id, iso))
            if rec:
                attendance[iso] = {
                    "id": rec["id"],
                    "status": rec["status"],
                    "reason": rec["reason"],
                    "is_locked": rec["is_locked"],
                }
            else:
                attendance[iso] = {"id": None, "status": "NOT_MARKED", "reason": "", "is_locked": False}
        students_data.append({
            "id": st.id,
            "full_name": st.full_name,
            "attendance": attendance,
        })

    return {
        "group": {"id": group.id, "name": group.name},
        "teacher": group.teacher.full_name if group.teacher else None,
        "month": f"{year:04d}-{month:02d}",
        "lesson_days": lesson_days,
        "students": students_data,
    }


# ─────────────────────────────────────────────────────────────
# Yozish servislari
# ─────────────────────────────────────────────────────────────


def _validate_reasons(records: list[dict]):
    """EXCUSED va LATE statuslari uchun sabab majburiy."""
    for r in records:
        if r["status"] in REASON_REQUIRED_STATUSES and not (r.get("reason") or "").strip():
            label = AttendanceStatus(r["status"]).label
            raise ValidationError(f"'{label}' status uchun sabab majburiy.")


@transaction.atomic
def bulk_create_attendance(
    *,
    group_id: int,
    lesson_date: date,
    records: list[dict],
    marked_by,
) -> list[Attendance]:
    """
    Bir dars uchun barcha o'quvchilar davomatini birdan yaratadi/yangilaydi.
    records: [{"student_id": X, "status": "PRESENT", "reason": ""}]

    Permission: teacher faqat o'z guruhini dars boshlangach 23:59 gacha.
    """
    from apps.groups.models import Group

    group = Group.objects.select_related("branch", "teacher").get(id=group_id)

    # Vaqt-oynasi / huquq tekshiruvi (backend himoyasi)
    allowed, code = can_edit_attendance(marked_by, group, lesson_date)
    if not allowed:
        raise PermissionDenied(edit_denied_message(code))

    # Sabab majburiyligi
    _validate_reasons(records)

    is_late = _is_late_submission(lesson_date)

    created = []
    for record in records:
        obj, was_created = Attendance.objects.update_or_create(
            student_id=record["student_id"],
            group=group,
            lesson_date=lesson_date,
            defaults={
                "branch": group.branch,
                "teacher": group.teacher,
                "status": record["status"],
                "reason": record.get("reason", ""),
                "marked_by": marked_by,
            },
        )
        # Yangilangan yozuvga updated_by yoziladi (yangi yaratilganga emas)
        if not was_created:
            obj.updated_by = marked_by
            obj.save(update_fields=["updated_by"])
        created.append(obj)

    if is_late:
        _notify_admin_late_submission(group, lesson_date, marked_by)

    # Absent bo'lgan o'quvchilarning ota-onasini xabardor qilish
    transaction.on_commit(
        lambda: _notify_parents_for_absences(
            group_id=group_id,
            lesson_date=lesson_date,
        )
    )

    # Ketma-ket kelmaslik (risk) tekshiruvi
    absent_student_ids = [
        r["student_id"] for r in records
        if r["status"] in ABSENT_STATUSES
    ]
    if absent_student_ids:
        transaction.on_commit(
            lambda: _check_consecutive_absences(absent_student_ids)
        )

    log_action(
        user=marked_by,
        action="attendance_submitted",
        obj=group,
        after_data={
            "lesson_date": str(lesson_date),
            "records_count": len(records),
            "is_late": is_late,
        },
    )

    return created


@transaction.atomic
def admin_correction(
    *,
    attendance: Attendance,
    new_status: str,
    reason: str,
    correction_reason: str,
    user,
) -> Attendance:
    """
    Admin o'tgan/qulflangan davomatni tuzatadi.
    correction_reason majburiy. Har o'zgarish audit logga yoziladi.
    """
    if not user.has_full_access and not user.is_branch_admin:
        raise PermissionDenied("Faqat admin davomatni tuzata oladi.")
    if not (correction_reason or "").strip():
        raise ValidationError("Tuzatish uchun sabab (correction_reason) majburiy.")
    if new_status in REASON_REQUIRED_STATUSES and not (reason or "").strip():
        label = AttendanceStatus(new_status).label
        raise ValidationError(f"'{label}' status uchun sabab majburiy.")

    before = {
        "status": attendance.status,
        "reason": attendance.reason,
        "is_locked": attendance.is_locked,
    }

    attendance.status = new_status
    attendance.reason = reason or ""
    attendance.correction_reason = correction_reason
    attendance.updated_by = user
    attendance.save(update_fields=["status", "reason", "correction_reason", "updated_by", "updated_at"])

    log_action(
        user=user,
        action="attendance_corrected",
        obj=attendance,
        before_data=before,
        after_data={
            "status": attendance.status,
            "reason": attendance.reason,
            "correction_reason": correction_reason,
        },
    )

    # Tuzatishdan keyin risk qayta tekshiriladi
    transaction.on_commit(lambda: _check_consecutive_absences([attendance.student_id]))

    return attendance


@transaction.atomic
def set_attendance_lock(*, attendance_ids: list[int], locked: bool, user) -> int:
    """Admin davomat yozuvlarini qulflaydi/ochadi."""
    if not user.has_full_access and not user.is_branch_admin:
        raise PermissionDenied("Faqat admin lock/unlock qila oladi.")

    qs = Attendance.objects.filter(id__in=attendance_ids)
    updated = qs.update(is_locked=locked, updated_by=user)

    log_action(
        user=user,
        action="attendance_lock" if locked else "attendance_unlock",
        after_data={"attendance_ids": attendance_ids, "locked": locked, "count": updated},
    )
    return updated


def _check_consecutive_absences(student_ids: list[int]):
    """
    Har bir o'quvchining oxirgi yozuvlari ketma-ket ABSENT/UNEXCUSED bo'lsa,
    admin va teacherga risk warning yuboradi.
    Notification xatosi davomat saqlashga ta'sir qilmasligi kerak.
    """
    try:
        from apps.notifications.tasks import notify_attendance_risk_task

        absent_statuses = ABSENT_STATUSES
        for student_id in set(student_ids):
            recent = list(
                Attendance.objects.filter(student_id=student_id)
                .order_by("-lesson_date")[:CONSECUTIVE_ABSENCE_RISK_THRESHOLD]
                .values_list("status", flat=True)
            )
            if (
                len(recent) >= CONSECUTIVE_ABSENCE_RISK_THRESHOLD
                and all(s in absent_statuses for s in recent)
            ):
                notify_attendance_risk_task.delay(student_id)
    except Exception as exc:  # noqa: BLE001
        logger.warning("Risk tekshiruvi xato: %s", exc)


def _is_late_submission(lesson_date: date) -> bool:
    """Dars sanasidan 24 soat o'tgan bo'lsa kechikkan hisoblanadi."""
    threshold = timezone.now() - timedelta(hours=LATE_SUBMISSION_THRESHOLD_HOURS)
    lesson_dt = timezone.make_aware(
        timezone.datetime.combine(lesson_date, timezone.datetime.min.time())
    )
    return lesson_dt < threshold


def _notify_admin_late_submission(group, lesson_date: date, teacher):
    from apps.notifications.tasks import send_late_attendance_warning_task
    send_late_attendance_warning_task.delay(
        group_id=group.id,
        lesson_date=str(lesson_date),
        teacher_id=teacher.id,
    )


def _notify_parents_for_absences(group_id: int, lesson_date: date):
    """Absent o'quvchilarning ota-onasini Telegram orqali xabardor qiladi."""
    from apps.notifications.tasks import notify_parent_absence_task

    absents = Attendance.objects.filter(
        group_id=group_id,
        lesson_date=lesson_date,
        status__in=ABSENT_STATUSES,
        parent_notified=False,
    ).select_related("student__parent")

    for attendance in absents:
        if attendance.student.parent and attendance.student.parent.telegram_chat_id:
            notify_parent_absence_task.delay(attendance.id)


def get_student_attendance_summary(
    student_id: int,
    year: int,
    month: int,
) -> dict:
    """Bolaning oylik davomat xulosasi — annotate bilan (§12.2)."""
    counts = Attendance.objects.filter(
        student_id=student_id,
        lesson_date__year=year,
        lesson_date__month=month,
    ).aggregate(
        present=Count("id", filter=Q(status=AttendanceStatus.PRESENT)),
        absent=Count("id", filter=Q(status=AttendanceStatus.ABSENT)),
        excused=Count("id", filter=Q(status=AttendanceStatus.EXCUSED)),
        unexcused=Count("id", filter=Q(status=AttendanceStatus.UNEXCUSED)),
        late=Count("id", filter=Q(status=AttendanceStatus.LATE)),
        sick=Count("id", filter=Q(status=AttendanceStatus.SICK)),
        on_vacation=Count("id", filter=Q(status=AttendanceStatus.ON_VACATION)),
        early_leave=Count("id", filter=Q(status=AttendanceStatus.EARLY_LEAVE)),
        not_picked_up=Count("id", filter=Q(status=AttendanceStatus.NOT_PICKED_UP)),
        # "Kelgan" deb hisoblanadiganlar (PRESENT_STATUSES)
        attended=Count("id", filter=Q(status__in=PRESENT_STATUSES)),
        total=Count("id"),
    )

    total = counts["total"] or 0
    rate = round((counts["attended"] or 0) / total * 100, 1) if total > 0 else 0.0

    return {**counts, "attendance_rate": rate}


def get_group_attendance_summary(group_id: int, lesson_date: date) -> dict:
    """Guruh bo'yicha bitta dars davomati xulosasi."""
    counts = Attendance.objects.filter(
        group_id=group_id,
        lesson_date=lesson_date,
    ).aggregate(
        present=Count("id", filter=Q(status=AttendanceStatus.PRESENT)),
        absent=Count("id", filter=Q(status=AttendanceStatus.ABSENT)),
        excused=Count("id", filter=Q(status=AttendanceStatus.EXCUSED)),
        unexcused=Count("id", filter=Q(status=AttendanceStatus.UNEXCUSED)),
        late=Count("id", filter=Q(status=AttendanceStatus.LATE)),
        total=Count("id"),
    )
    return counts


def get_groups_missing_attendance(branch_id: Optional[int] = None) -> list:
    """
    Bugun dars bo'lishi kerak, lekin davomat kiritilmagan guruhlar.
    Celery reminder uchun ishlatiladi.
    """
    from apps.groups.models import Group, GroupSchedule, GroupStatus
    from apps.schedules.models import LessonInstance, LessonStatus

    today = date.today()
    today_weekday = today.isoweekday()  # 1=Monday

    # Bugun dars jadvaliga ega aktiv guruhlar
    groups_with_lessons = (
        Group.objects.filter(
            status=GroupStatus.ACTIVE,
            schedules__weekday=today_weekday,
        )
        .distinct()
    )

    if branch_id:
        groups_with_lessons = groups_with_lessons.filter(branch_id=branch_id)

    # Davomat kiritilgan guruhlar
    submitted_group_ids = set(
        Attendance.objects.filter(lesson_date=today).values_list("group_id", flat=True)
    )

    missing = [g for g in groups_with_lessons if g.id not in submitted_group_ids]
    return missing
