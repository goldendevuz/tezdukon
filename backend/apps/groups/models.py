"""Guruh (Group) modeli va dars jadvali."""

from django.db import models


class GroupStatus(models.TextChoices):
    PLANNED = "PLANNED", "Rejalashtirilgan"
    ACTIVE = "ACTIVE", "Faol"
    PAUSED = "PAUSED", "To'xtatilgan"
    COMPLETED = "COMPLETED", "Tugatilgan"
    ARCHIVED = "ARCHIVED", "Arxivlangan"


class WeekDay(models.IntegerChoices):
    MONDAY = 1, "Dushanba"
    TUESDAY = 2, "Seshanba"
    WEDNESDAY = 3, "Chorshanba"
    THURSDAY = 4, "Payshanba"
    FRIDAY = 5, "Juma"
    SATURDAY = 6, "Shanba"
    SUNDAY = 7, "Yakshanba"


class Group(models.Model):
    branch = models.ForeignKey(
        "branches.Branch",
        on_delete=models.CASCADE,
        related_name="groups",
        db_index=True,
    )
    name = models.CharField(max_length=200, db_index=True)
    course = models.ForeignKey(
        "courses.Course",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="groups",
    )
    teacher = models.ForeignKey(
        "users.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="teaching_groups",
        db_index=True,
    )
    assistant_teacher = models.ForeignKey(
        "users.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assistant_groups",
    )
    monthly_fee = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    room = models.CharField(max_length=50, blank=True)
    capacity = models.PositiveIntegerField(default=20)
    status = models.CharField(
        max_length=20, choices=GroupStatus.choices, default=GroupStatus.PLANNED, db_index=True
    )
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Guruh"
        verbose_name_plural = "Guruhlar"
        ordering = ["branch", "name"]
        indexes = [
            models.Index(fields=["branch", "status"]),
            models.Index(fields=["teacher", "status"]),
        ]

    def __str__(self):
        return f"{self.branch.name} / {self.name}"


class GroupSchedule(models.Model):
    """Guruh dars jadvali — hafta kunlari va vaqt."""

    group = models.ForeignKey(Group, on_delete=models.CASCADE, related_name="schedules")
    weekday = models.IntegerField(choices=WeekDay.choices)
    start_time = models.TimeField()
    end_time = models.TimeField()
    room = models.CharField(max_length=50, blank=True)
    # §17 Boshqariladigan xona (konflikt tekshiruvi uchun). Matn `room` moslik uchun saqlanadi.
    room_ref = models.ForeignKey(
        "scheduling.Room", on_delete=models.SET_NULL, null=True, blank=True,
        related_name="schedules",
    )
    effective_from = models.DateField()
    effective_to = models.DateField(null=True, blank=True)

    class Meta:
        verbose_name = "Dars jadvali"
        verbose_name_plural = "Dars jadvallari"
        ordering = ["weekday", "start_time"]

    def __str__(self):
        return f"{self.group.name} - {self.get_weekday_display()} {self.start_time}"
