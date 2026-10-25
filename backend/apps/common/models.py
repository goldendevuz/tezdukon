"""Umumiy modellar — mas'ullik (responsibility) tarixi."""

from django.db import models


class ResponsibilityRole(models.TextChoices):
    """Kim nima uchun mas'ul — rol turlari."""

    GROUP_TEACHER = "GROUP_TEACHER", "Guruh tarbiyachisi"
    GROUP_ASSISTANT = "GROUP_ASSISTANT", "Yordamchi tarbiyachi"
    STUDENT_PARENT = "STUDENT_PARENT", "Bolaning mas'ul ota-onasi"
    BRANCH_MANAGER = "BRANCH_MANAGER", "Filial rahbari"


#: Rol -> (subyekt maydoni, mas'ul shaxs maydoni, subyektdagi joriy FK nomi)
ROLE_SPEC = {
    ResponsibilityRole.GROUP_TEACHER: ("group", "user", "teacher"),
    ResponsibilityRole.GROUP_ASSISTANT: ("group", "user", "assistant_teacher"),
    ResponsibilityRole.STUDENT_PARENT: ("student", "parent", "parent"),
    ResponsibilityRole.BRANCH_MANAGER: ("branch", "user", None),
}


class ResponsibilityAssignment(models.Model):
    """
    Mas'ullik davri — kim, qaysi obyekt uchun, qaysi sanadan qaysi sanagacha
    javobgar bo'lgan. Yozuvlar o'chirilmaydi: tayinlash o'zgarganda avvalgi
    davr yopiladi va yangisi ochiladi (§ mas'ullik tarixi).
    """

    role = models.CharField(max_length=32, choices=ResponsibilityRole.choices, db_index=True)

    # Subyekt — mas'ullik nimaga tegishli (roliga qarab bittasi to'ldiriladi)
    group = models.ForeignKey(
        "groups.Group", on_delete=models.CASCADE, null=True, blank=True,
        related_name="responsibility_assignments",
    )
    student = models.ForeignKey(
        "students.Student", on_delete=models.CASCADE, null=True, blank=True,
        related_name="responsibility_assignments",
    )
    branch = models.ForeignKey(
        "branches.Branch", on_delete=models.CASCADE, null=True, blank=True,
        related_name="responsibility_assignments",
    )

    # Mas'ul shaxs — xodim (user) yoki ota-ona (parent)
    user = models.ForeignKey(
        "users.User", on_delete=models.PROTECT, null=True, blank=True,
        related_name="responsibility_assignments",
    )
    parent = models.ForeignKey(
        "parents.Parent", on_delete=models.PROTECT, null=True, blank=True,
        related_name="responsibility_assignments",
    )

    start_date = models.DateField(db_index=True)
    #: null — mas'ullik hozir ham davom etmoqda
    end_date = models.DateField(null=True, blank=True, db_index=True)

    reason = models.TextField(blank=True, help_text="Tayinlash sababi")
    end_reason = models.TextField(blank=True, help_text="Yakunlash sababi")

    created_by = models.ForeignKey(
        "users.User", on_delete=models.SET_NULL, null=True, blank=True,
        related_name="responsibility_created",
    )
    ended_by = models.ForeignKey(
        "users.User", on_delete=models.SET_NULL, null=True, blank=True,
        related_name="responsibility_ended",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Mas'ullik davri"
        verbose_name_plural = "Mas'ullik tarixi"
        ordering = ["-start_date", "-created_at"]
        indexes = [
            models.Index(fields=["role", "group", "start_date"]),
            models.Index(fields=["role", "student", "start_date"]),
            models.Index(fields=["role", "branch", "start_date"]),
            models.Index(fields=["role", "end_date"]),
        ]

    # --- yordamchilar -------------------------------------------------

    @property
    def subject(self):
        return self.group or self.student or self.branch

    @property
    def person(self):
        return self.user or self.parent

    @property
    def person_name(self) -> str:
        p = self.person
        if p is None:
            return "—"
        return getattr(p, "full_name", None) or str(p)

    @property
    def is_active(self) -> bool:
        return self.end_date is None

    def __str__(self):
        end = self.end_date.isoformat() if self.end_date else "hozirgacha"
        return f"{self.get_role_display()}: {self.person_name} ({self.start_date} — {end})"
