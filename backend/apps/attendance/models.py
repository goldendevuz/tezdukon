"""Davomat (Attendance) modeli."""

from django.db import models


class AttendanceStatus(models.TextChoices):
    """§12.2 — bola davomat statuslari."""

    PRESENT = "PRESENT", "Keldi"
    ABSENT = "ABSENT", "Kelmadi"
    EXCUSED = "EXCUSED", "Sababli"
    UNEXCUSED = "UNEXCUSED", "Uzrsiz"
    LATE = "LATE", "Kechikdi"
    SICK = "SICK", "Kasal"
    ON_VACATION = "ON_VACATION", "Ta'tilda"
    EARLY_LEAVE = "EARLY_LEAVE", "Erta ketdi"
    NOT_PICKED_UP = "NOT_PICKED_UP", "Hali olib ketilmagan"
    CANCELED = "CANCELED", "Bekor qilindi"  # kurs tomonidan bekor qilingan dars
    MOVED = "MOVED", "Ko'chirildi"  # boshqa kunga ko'chirilgan dars


#: "Kelgan" deb hisoblanadigan statuslar (davomat foizi uchun)
PRESENT_STATUSES = (
    AttendanceStatus.PRESENT,
    AttendanceStatus.LATE,
    AttendanceStatus.EARLY_LEAVE,
    AttendanceStatus.NOT_PICKED_UP,
)

#: Kelmagan, lekin uzrli hisoblanadigan statuslar
EXCUSED_STATUSES = (
    AttendanceStatus.EXCUSED,
    AttendanceStatus.SICK,
    AttendanceStatus.ON_VACATION,
)

#: Uzrsiz kelmagan
ABSENT_STATUSES = (
    AttendanceStatus.ABSENT,
    AttendanceStatus.UNEXCUSED,
)

#: Dars o'tkazilmadi — hisob-kitobga qo'shilmaydi (bekor/ko'chirilgan)
NOT_HELD_STATUSES = (
    AttendanceStatus.CANCELED,
    AttendanceStatus.MOVED,
)


class Attendance(models.Model):
    student = models.ForeignKey(
        "students.Student",
        on_delete=models.CASCADE,
        related_name="attendances",
        db_index=True,
    )
    group = models.ForeignKey(
        "groups.Group",
        on_delete=models.CASCADE,
        related_name="attendances",
        db_index=True,
    )
    branch = models.ForeignKey(
        "branches.Branch",
        on_delete=models.CASCADE,
        related_name="attendances",
        db_index=True,
    )
    teacher = models.ForeignKey(
        "users.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="marked_attendances",
    )

    lesson_date = models.DateField(db_index=True)
    status = models.CharField(max_length=20, choices=AttendanceStatus.choices, db_index=True)
    reason = models.TextField(blank=True, help_text="Sabab (uzrli bo'lsa)")

    marked_by = models.ForeignKey(
        "users.User", on_delete=models.SET_NULL, null=True, related_name="attendance_marks"
    )
    marked_at = models.DateTimeField(auto_now_add=True)
    updated_by = models.ForeignKey(
        "users.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="attendance_updates"
    )
    updated_at = models.DateTimeField(auto_now=True)

    # Admin tomonidan qulflangan — teacher tahrirlay olmaydi
    is_locked = models.BooleanField(default=False, db_index=True)
    # Admin o'tgan davomatni tuzatganda majburiy sabab
    correction_reason = models.TextField(blank=True)

    # Parent xabardor qilinganmi
    parent_notified = models.BooleanField(default=False)

    class Meta:
        verbose_name = "Davomat"
        verbose_name_plural = "Davomatlar"
        unique_together = [("student", "group", "lesson_date")]
        indexes = [
            models.Index(fields=["group", "lesson_date"]),
            models.Index(fields=["student", "lesson_date"]),
            models.Index(fields=["lesson_date", "status"]),
            models.Index(fields=["branch", "lesson_date"]),
        ]

    def __str__(self):
        return f"{self.student} — {self.lesson_date} — {self.get_status_display()}"
