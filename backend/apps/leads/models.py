"""Lead (potentsial o'quvchi) CRM modeli."""

from django.db import models


class LeadStatus(models.TextChoices):
    # §13.1 Voronka bosqichlari (tartib bilan)
    NEW = "NEW", "Yangi murojaat"
    CONTACTED = "CONTACTED", "Bog'lanildi"
    MEETING_SCHEDULED = "MEETING_SCHEDULED", "Uchrashuv belgilandi"
    VISITED = "VISITED", "Bog'chaga tashrif buyurdi"
    TRIAL_SCHEDULED = "TRIAL_SCHEDULED", "Sinov kuni belgilandi"
    TRIAL_ATTENDED = "TRIAL_ATTENDED", "Sinovga keldi"
    TRIAL_MISSED = "TRIAL_MISSED", "Sinovga kelmadi"
    DOCS_PENDING = "DOCS_PENDING", "Hujjatlar kutilmoqda"
    CONTRACT_READY = "CONTRACT_READY", "Shartnoma tayyorlandi"
    PAYMENT_PENDING = "PAYMENT_PENDING", "To'lov kutilmoqda"
    CONVERTED = "CONVERTED", "Qabul qilindi"

    # §13.2 Qo'shimcha (yo'qotish) statuslari
    NO_ANSWER = "NO_ANSWER", "Javob bermadi"
    CALL_LATER = "CALL_LATER", "Keyinroq bog'lanish"
    CHOSE_OTHER = "CHOSE_OTHER", "Boshqa bog'chani tanladi"
    PRICE_MISMATCH = "PRICE_MISMATCH", "Narx mos kelmadi"
    NO_SPACE = "NO_SPACE", "Joy mavjud emas"
    REJECTED = "REJECTED", "Rad etildi"
    LOST = "LOST", "Yo'qotilgan lead"
    ARCHIVED = "ARCHIVED", "Arxivlangan"


#: §13.1 Voronka bosqichlari — tartib muhim (pipeline ko'rinishi shu tartibda)
FUNNEL_STAGES = (
    LeadStatus.NEW,
    LeadStatus.CONTACTED,
    LeadStatus.MEETING_SCHEDULED,
    LeadStatus.VISITED,
    LeadStatus.TRIAL_SCHEDULED,
    LeadStatus.TRIAL_ATTENDED,
    LeadStatus.DOCS_PENDING,
    LeadStatus.CONTRACT_READY,
    LeadStatus.PAYMENT_PENDING,
    LeadStatus.CONVERTED,
)

#: §13.2 Yo'qotilgan / yopilgan statuslar
LOST_STATUSES = (
    LeadStatus.NO_ANSWER,
    LeadStatus.CALL_LATER,
    LeadStatus.CHOSE_OTHER,
    LeadStatus.PRICE_MISMATCH,
    LeadStatus.NO_SPACE,
    LeadStatus.REJECTED,
    LeadStatus.LOST,
    LeadStatus.TRIAL_MISSED,
)

#: Yakuniy (o'zgarmaydigan) — konvertatsiya qilingan
FINAL_STATUSES = (LeadStatus.CONVERTED, LeadStatus.ARCHIVED)


class LeadSource(models.TextChoices):
    INSTAGRAM = "INSTAGRAM", "Instagram"
    TELEGRAM = "TELEGRAM", "Telegram"
    WEBSITE = "WEBSITE", "Veb-sayt"
    WALK_IN = "WALK_IN", "Bevosita"
    REFERRAL = "REFERRAL", "Tavsiya"
    CALL = "CALL", "Qo'ng'iroq"
    ADS = "ADS", "Reklama"
    OTHER = "OTHER", "Boshqa"


class Lead(models.Model):
    branch = models.ForeignKey(
        "branches.Branch",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="leads",
        db_index=True,
    )
    first_name = models.CharField(max_length=100)
    last_name = models.CharField(max_length=100, blank=True)
    phone = models.CharField(max_length=20, db_index=True)
    parent_name = models.CharField(max_length=200, blank=True)
    interested_course = models.ForeignKey(
        "courses.Course", on_delete=models.SET_NULL, null=True, blank=True
    )

    source = models.CharField(max_length=20, choices=LeadSource.choices, default=LeadSource.OTHER)
    status = models.CharField(
        max_length=30, choices=LeadStatus.choices, default=LeadStatus.NEW, db_index=True
    )

    assigned_to = models.ForeignKey(
        "users.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assigned_leads",
    )

    # §13.3 Lead kartasi qo'shimcha maydonlari
    child_name = models.CharField(max_length=150, blank=True, verbose_name="Bola ismi")
    interested_group = models.ForeignKey(
        "groups.Group", on_delete=models.SET_NULL, null=True, blank=True,
        related_name="interested_leads", verbose_name="Qiziqqan guruh",
    )
    expected_start_date = models.DateField(
        null=True, blank=True, verbose_name="Kutilayotgan boshlanish sanasi",
    )
    lost_reason = models.TextField(blank=True, verbose_name="Yo'qotish sababi")

    follow_up_date = models.DateField(null=True, blank=True)
    trial_date = models.DateTimeField(null=True, blank=True)
    converted_at = models.DateTimeField(null=True, blank=True)
    converted_student = models.ForeignKey(
        "students.Student",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="lead_source",
    )
    converted_parent = models.ForeignKey(
        "parents.Parent",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
    )

    comment = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Lead"
        verbose_name_plural = "Leadlar"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["branch", "status"]),
            models.Index(fields=["status"]),
            models.Index(fields=["assigned_to", "status"]),
            models.Index(fields=["follow_up_date"]),
        ]

    def __str__(self):
        return f"{self.first_name} {self.last_name} ({self.phone})"


class LeadStatusHistory(models.Model):
    """Lead status tarixini saqlash."""

    lead = models.ForeignKey(Lead, on_delete=models.CASCADE, related_name="status_history")
    old_status = models.CharField(max_length=30, blank=True)
    new_status = models.CharField(max_length=30)
    changed_by = models.ForeignKey("users.User", on_delete=models.SET_NULL, null=True)
    comment = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
