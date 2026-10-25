"""
Tarbiyachi kabineti uchun read-only selektorlar.

`TeacherDashboardView` shu yerdan o'qiydi. Frontend (`TeacherDashboard.tsx`)
`today_groups`, `attendance_pending_count`, `total_groups`, `total_students`
kalitlarini kutadi.
"""

from django.db.models import Count
from django.utils import timezone


def get_teacher_dashboard(user) -> dict:
    """Tarbiyachining bugungi darslari va davomat holati."""
    from apps.attendance.models import Attendance
    from apps.groups.models import Group, GroupStatus
    from apps.students.models import ATTENDING_STATUSES, Student

    today = timezone.localdate()
    weekday = today.isoweekday()  # 1=Du ... 7=Ya

    groups = list(
        Group.objects.filter(teacher=user, status=GroupStatus.ACTIVE)
        .select_related("branch")
        .prefetch_related("schedules")
    )
    group_ids = [g.id for g in groups]

    # Guruh bo'yicha bola soni — bitta so'rovda
    counts = {
        row["group_id"]: row["n"]
        for row in Student.objects.filter(
            group_id__in=group_ids, status__in=ATTENDING_STATUSES
        )
        .values("group_id")
        .annotate(n=Count("id"))
    }

    # Bugun davomat kiritilgan guruhlar
    marked_group_ids = set(
        Attendance.objects.filter(group_id__in=group_ids, lesson_date=today)
        .values_list("group_id", flat=True)
        .distinct()
    )

    today_groups = []
    for group in groups:
        # Bugungi hafta kuniga to'g'ri keladigan, amaldagi jadval
        slots = [
            s
            for s in group.schedules.all()
            if s.weekday == weekday
            and s.effective_from <= today
            and (s.effective_to is None or s.effective_to >= today)
        ]
        if not slots:
            continue

        slots.sort(key=lambda s: s.start_time)
        today_groups.append({
            "id": group.id,
            "name": group.name,
            "branch": group.branch.name if group.branch else None,
            "student_count": counts.get(group.id, 0),
            "attendance_submitted": group.id in marked_group_ids,
            "schedule": [
                {
                    "start": s.start_time.strftime("%H:%M"),
                    "end": s.end_time.strftime("%H:%M"),
                    "room": s.room or "",
                }
                for s in slots
            ],
        })

    today_groups.sort(key=lambda g: g["schedule"][0]["start"])

    return {
        "today_groups": today_groups,
        "attendance_pending_count": sum(
            1 for g in today_groups if not g["attendance_submitted"]
        ),
        "total_groups": len(groups),
        "total_students": sum(counts.values()),
    }
