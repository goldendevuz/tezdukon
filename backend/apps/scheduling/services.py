"""
§17 Rejalashtirish sehrgari — konflikt tekshiruvi va bo'sh vaqt taklifi.

Uch asosiy funksiya barcha rejalashtirish joylarida qayta ishlatiladi:
  - check_conflicts(): berilgan slot xona yoki o'qituvchi bilan to'qnashadimi.
  - available_rooms(): berilgan vaqtда bo'sh xonalar.
  - suggest_slots(): berilgan kun uchun bo'sh vaqt oynalari (xona/o'qituvchi bo'yicha).

Barcha tekshiruvlar filial doirasida; faqat amaldagi (effective) jadvallar
va faol guruhlar hisobga olinadi.
"""

from datetime import date, datetime, time, timedelta


def _overlaps(a_start: time, a_end: time, b_start: time, b_end: time) -> bool:
    """Ikki vaqt oralig'i kesishadimi (chegara tegishi konflikt emas)."""
    return a_start < b_end and b_start < a_end


def _active_schedules(branch_id, weekday, on_date=None, exclude_group_id=None):
    """Filialning shu kundagi amaldagi jadvallari."""
    from apps.groups.models import GroupSchedule, GroupStatus

    on_date = on_date or date.today()
    qs = GroupSchedule.objects.filter(
        group__branch_id=branch_id,
        group__status=GroupStatus.ACTIVE,
        weekday=weekday,
        effective_from__lte=on_date,
    ).filter(
        models_q_effective_to(on_date)
    ).select_related("group", "group__teacher", "room_ref")

    if exclude_group_id:
        qs = qs.exclude(group_id=exclude_group_id)
    return qs


def models_q_effective_to(on_date):
    from django.db.models import Q

    return Q(effective_to__isnull=True) | Q(effective_to__gte=on_date)


def check_conflicts(
    *, branch_id, weekday, start_time, end_time,
    room_id=None, teacher_id=None, exclude_group_id=None, on_date=None,
) -> dict:
    """
    Berilgan slot xona yoki o'qituvchi bilan to'qnashadimi.

    -> {has_conflict, room_conflicts: [...], teacher_conflicts: [...]}
    """
    room_conflicts = []
    teacher_conflicts = []

    for sch in _active_schedules(branch_id, weekday, on_date, exclude_group_id):
        if not _overlaps(start_time, end_time, sch.start_time, sch.end_time):
            continue

        # Xona to'qnashuvi
        if room_id and sch.room_ref_id == room_id:
            room_conflicts.append({
                "group": sch.group.name,
                "time": f"{sch.start_time:%H:%M}–{sch.end_time:%H:%M}",
                "room": sch.room_ref.name if sch.room_ref else sch.room,
            })

        # O'qituvchi to'qnashuvi
        if teacher_id and sch.group.teacher_id == teacher_id:
            teacher_conflicts.append({
                "group": sch.group.name,
                "time": f"{sch.start_time:%H:%M}–{sch.end_time:%H:%M}",
                "teacher": sch.group.teacher.full_name if sch.group.teacher else "",
            })

    return {
        "has_conflict": bool(room_conflicts or teacher_conflicts),
        "room_conflicts": room_conflicts,
        "teacher_conflicts": teacher_conflicts,
    }


def available_rooms(*, branch_id, weekday, start_time, end_time, exclude_group_id=None, on_date=None) -> list[dict]:
    """Berilgan vaqt oynasида bo'sh (band bo'lmagan) xonalar."""
    from apps.scheduling.models import Room

    busy_room_ids = set()
    for sch in _active_schedules(branch_id, weekday, on_date, exclude_group_id):
        if sch.room_ref_id and _overlaps(start_time, end_time, sch.start_time, sch.end_time):
            busy_room_ids.add(sch.room_ref_id)

    rooms = Room.objects.filter(branch_id=branch_id, is_active=True).order_by("name")
    return [
        {"id": r.id, "name": r.name, "capacity": r.capacity, "floor": r.floor}
        for r in rooms
        if r.id not in busy_room_ids
    ]


def teacher_is_free(*, branch_id, weekday, start_time, end_time, teacher_id, exclude_group_id=None, on_date=None) -> bool:
    for sch in _active_schedules(branch_id, weekday, on_date, exclude_group_id):
        if sch.group.teacher_id == teacher_id and _overlaps(start_time, end_time, sch.start_time, sch.end_time):
            return False
    return True


def suggest_slots(
    *, branch_id, weekday, duration_minutes=60,
    room_id=None, teacher_id=None, exclude_group_id=None,
    day_start="08:00", day_end="19:00", step_minutes=30, on_date=None,
) -> list[dict]:
    """
    Berilgan kun uchun bo'sh vaqt oynalarini taklif qiladi.

    Xona va/yoki o'qituvchi band bo'lmagan davrlar. `step_minutes` — qidiruv
    qadamlari (masalan har 30 daqiqada boshlanadigan slotlar).
    """
    d_start = datetime.strptime(day_start, "%H:%M").time()
    d_end = datetime.strptime(day_end, "%H:%M").time()
    duration = timedelta(minutes=duration_minutes)
    step = timedelta(minutes=step_minutes)

    # Band oraliqlar (xona yoki o'qituvchi bo'yicha)
    busy = []
    for sch in _active_schedules(branch_id, weekday, on_date, exclude_group_id):
        relevant = (
            (room_id and sch.room_ref_id == room_id)
            or (teacher_id and sch.group.teacher_id == teacher_id)
        )
        if relevant:
            busy.append((sch.start_time, sch.end_time))

    slots = []
    cur = datetime.combine(date.today(), d_start)
    end_limit = datetime.combine(date.today(), d_end)

    while cur + duration <= end_limit:
        s = cur.time()
        e = (cur + duration).time()
        if not any(_overlaps(s, e, bs, be) for bs, be in busy):
            slots.append({"start": f"{s:%H:%M}", "end": f"{e:%H:%M}"})
        cur += step

    return slots
