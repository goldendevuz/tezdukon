"""
Demo ma'lumot to'ldirish — bo'sh biznes table'larini real ma'lumot va TARIX bilan.

Idempotent emas: takroriy chaqirish ko'proq tarix qo'shadi. Odatда bir marta
ishlatiladi. Faqat biznes domenlari; framework (celery/session/token) tegilmaydi.

    python manage.py seed_demo
    python manage.py seed_demo --wipe   # avval demo tarixni tozalaydi
"""

import random
from datetime import date, datetime, time, timedelta
from decimal import Decimal

from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

R = random.Random(2026)


def months_back(n):
    """Bugundan n oy oldingi (yil, oy) juftliklari, eng eskisi birinchi."""
    today = timezone.localdate()
    out = []
    for i in range(n, -1, -1):
        y, m = today.year, today.month - i
        while m <= 0:
            m += 12
            y -= 1
        out.append((y, m))
    return out


class Command(BaseCommand):
    help = "Bo'sh biznes table'larni demo ma'lumot va tarix bilan to'ldiradi"

    def add_arguments(self, parser):
        parser.add_argument("--wipe", action="store_true", help="Avval demo tarixni tozalaydi")

    @transaction.atomic
    def handle(self, *args, **opts):
        from apps.branches.models import Branch
        from apps.students.models import ATTENDING_STATUSES, Student
        from apps.employees.models import Employee
        from apps.users.models import User

        self.owner = User.objects.filter(is_superuser=True).first()
        self.branches = list(Branch.objects.all())
        self.students = list(
            Student.objects.filter(status__in=ATTENDING_STATUSES)
            .select_related("branch", "group", "parent")
        )
        self.employees = list(Employee.objects.select_related("user", "branch"))
        if not self.branches or not self.students:
            self.stdout.write(self.style.ERROR("Filial yoki bola yo'q — avval seed_data ishlating."))
            return

        if opts["wipe"]:
            self._wipe()

        self._seed_tariffs_and_invoices()
        self._seed_meals()
        self._seed_health()
        self._seed_documents()
        self._seed_payroll()
        self._seed_kpi()
        self._seed_deliveries()
        self._seed_daily_reports()
        self._seed_attendance()
        self._seed_expenses()
        self._seed_notifications()
        self._seed_leads()
        self._seed_telegram()
        self._seed_ai()
        self._seed_gateway_webhooks()

        self.stdout.write(self.style.SUCCESS("\nDemo ma'lumot va tarix to'ldirildi."))
        self._summary()

    # ── Yordamchi: created_at (auto_now_add) ni orqaga surish ──
    def _backdate(self, qs, dt):
        qs.update(created_at=dt)

    # ─────────────────────────────────────────────────────────
    # §14 Tarif, xizmat, hisob-faktura + to'lov tarixi
    # ─────────────────────────────────────────────────────────
    def _seed_tariffs_and_invoices(self):
        from apps.billing.models import ExtraService, Invoice, InvoiceStatus, StudentService, StudentTariff, Tariff
        from apps.billing.services import generate_invoice, issue_invoice, send_invoice
        from apps.payments.services import create_payment

        periods = months_back(4)  # oxirgi 5 oy (shu oy bilan)
        start = date(periods[0][0], periods[0][1], 1)

        tariff_by_branch = {}
        for br in self.branches:
            t, _ = Tariff.objects.get_or_create(
                name="Standart oylik", branch=br,
                defaults={"price": Decimal(R.choice([500000, 600000, 700000])),
                          "late_fee_percent": Decimal("5"), "effective_from": date(2026, 1, 1)},
            )
            tariff_by_branch[br.id] = t
            for nm, price in [("Ovqatlanish", 300000), ("Transport", 200000), ("To'garak", 150000)]:
                ExtraService.objects.get_or_create(
                    name=nm, branch=br, defaults={"price": Decimal(price), "period": "MONTHLY"})

        svc_pool = list(ExtraService.objects.all())

        made = paid = 0
        for st in self.students:
            if not st.branch_id or not st.group_id:
                continue
            tariff = tariff_by_branch.get(st.branch_id)
            if not tariff:
                continue
            StudentTariff.objects.get_or_create(
                student=st, tariff=tariff, defaults={"started_on": start})
            # ~40% bolaga qo'shimcha xizmat
            if R.random() < 0.4:
                svc = R.choice([s for s in svc_pool if s.branch_id == st.branch_id] or svc_pool)
                StudentService.objects.get_or_create(
                    student=st, service=svc, defaults={"started_on": start})

            # Har oy uchun invoice yaratamiz + rasmiylashtiramiz/yuboramiz
            for (y, m) in periods:
                try:
                    inv = generate_invoice(st, y, m, user=self.owner)
                    if inv.status == InvoiceStatus.DRAFT:
                        issue_invoice(inv, self.owner)
                        send_invoice(inv, self.owner)
                    made += 1
                except Exception:
                    pass

            # To'lov tarixi: oxirgi 1-2 oyni qarzda qoldirib qolganini to'laymiz
            open_invs = list(Invoice.objects.filter(student=st).order_by("period_year", "period_month"))
            leave_debt = R.choice([0, 1, 1, 2])  # ba'zilarda qarz qoladi (aging uchun)
            to_pay = open_invs[: max(0, len(open_invs) - leave_debt)]
            for inv in to_pay:
                if inv.balance <= 0:
                    continue
                pay_date = date(inv.period_year, inv.period_month, R.randint(3, 12))
                p = create_payment(
                    student=st, amount=inv.balance,
                    payment_month=inv.period_month, payment_year=inv.period_year,
                    method=R.choice(["CASH", "CLICK", "PAYME", "CARD"]),
                    created_by=self.owner, payment_date=pay_date,
                    comment="Demo to'lov",
                )
                paid += 1

        self.stdout.write(f"  billing: {made} invoice, {paid} to'lov")

    # ─────────────────────────────────────────────────────────
    # §18.1 Menyu tarixi
    # ─────────────────────────────────────────────────────────
    def _seed_meals(self):
        from apps.meals.models import DailyMenu, Dish, MealType, MenuItem, MenuStatus

        dishes = []
        catalog = [
            ("Sutli bo'tqa", "sut", 220), ("Grechka bo'tqa", "", 190),
            ("Tovuqli sho'rva", "", 260), ("Kartoshkali pyure", "sut", 210),
            ("Sabzavotli salat", "", 90), ("Yong'oqli pirog", "yong'oq, tuxum", 410),
            ("Mevali kompot", "", 70), ("Tvorog", "sut", 150),
            ("Makaron", "gluten", 300), ("Baliqli kotlet", "baliq", 280),
        ]
        for nm, alg, cal in catalog:
            d, _ = Dish.objects.get_or_create(name=nm, defaults={"allergens": alg, "calories": cal})
            dishes.append(d)

        meals = [MealType.BREAKFAST, MealType.LUNCH, MealType.SNACK]
        cnt = 0
        for br in self.branches:
            for i in range(7):  # oxirgi 7 kun
                day = timezone.localdate() - timedelta(days=i)
                menu, created = DailyMenu.objects.get_or_create(
                    branch=br, menu_date=day, defaults={"created_by": self.owner})
                if not created:
                    continue
                for mt in meals:
                    MenuItem.objects.create(
                        menu=menu, meal_type=mt, dish=R.choice(dishes),
                        portion_count=R.randint(15, 30))
                # o'tgan kunlar e'lon qilingan
                if i > 0:
                    menu.status = MenuStatus.PUBLISHED
                    menu.published_at = timezone.now()
                    menu.save(update_fields=["status", "published_at"])
                cnt += 1
        self.stdout.write(f"  meals: {len(dishes)} taom, {cnt} kunlik menyu")

    # ─────────────────────────────────────────────────────────
    # §18.2 Sog'liq: profil, emlash, dori
    # ─────────────────────────────────────────────────────────
    def _seed_health(self):
        from apps.health.models import BloodGroup, HealthProfile, MedicationOrder, MedicationStatus, Vaccination

        vaccines = ["BCG", "Gepatit B", "Poliomielit", "AKDS", "Qizamiq", "Gripp"]
        prof = vac = med = 0
        for st in self.students:
            p, created = HealthProfile.objects.get_or_create(
                student=st,
                defaults={"blood_group": R.choice(BloodGroup.values),
                          "allergies": R.choice(["", "", "yong'oq", "sut", "changga allergiya"]),
                          "emergency_contact_name": (st.parent.full_name if st.parent else "Ota-ona"),
                          "emergency_contact_phone": (st.parent.phone if st.parent else "+998900000000"),
                          "updated_by": self.owner})
            if created:
                prof += 1
            # emlashlar
            for vn in R.sample(vaccines, R.randint(2, 4)):
                _, c = Vaccination.objects.get_or_create(
                    student=st, name=vn, dose_number=1,
                    defaults={"given_date": timezone.localdate() - timedelta(days=R.randint(120, 900)),
                              "created_by": self.owner})
                if c:
                    vac += 1
        # bir nechta dori tayinlovi (amalda + yakunlangan)
        for st in R.sample(self.students, min(5, len(self.students))):
            resp = R.choice(self.employees).user if self.employees else self.owner
            mo = MedicationOrder.objects.create(
                student=st, medication_name=R.choice(["Paratsetamol", "Vitamin D", "Antigistamin"]),
                dosage="5 ml", schedule_note="Kuniga 2 marta",
                start_date=timezone.localdate() - timedelta(days=10),
                end_date=timezone.localdate() + timedelta(days=4),
                responsible=resp, parent_consent=True,
                doctor_document_note="Spravka №" + str(R.randint(1000, 9999)),
                status=MedicationStatus.ACTIVE, created_by=self.owner)
            med += 1
            # berilgan dori faktlari (tarix)
            from apps.health.models import MedicationAdministration
            for k in range(R.randint(1, 3)):
                MedicationAdministration.objects.create(
                    order=mo, given_at=timezone.now() - timedelta(days=k, hours=2),
                    dose_given="5 ml", given_by=resp, note="Ovqatdan keyin")
        self.stdout.write(f"  health: {prof} profil, {vac} emlash, {med} dori tayinlovi")

    # ─────────────────────────────────────────────────────────
    # §19 Hujjatlar
    # ─────────────────────────────────────────────────────────
    def _seed_documents(self):
        from apps.documents.models import Document, DocumentType

        types_child = [
            (DocumentType.BIRTH_CERTIFICATE, "tugilganlik.pdf", True),
            (DocumentType.CONTRACT, "shartnoma.pdf", False),
            (DocumentType.MEDICAL_CERTIFICATE, "tibbiy.pdf", True),
        ]
        cnt = 0
        for st in R.sample(self.students, min(20, len(self.students))):
            dt, fname, sensitive = R.choice(types_child)
            f = ContentFile(b"%PDF-1.4 demo hujjat\n", name=fname)
            Document.objects.create(
                file=f, original_name=fname, document_type=dt,
                owner_type="student", owner_id=st.id, branch=st.branch,
                mime_type="application/pdf", size_bytes=24, checksum="demo" + str(st.id),
                is_sensitive=sensitive, scan_status="CLEAN", uploaded_by=self.owner)
            cnt += 1
        for emp in self.employees:
            f = ContentFile(b"%PDF-1.4 diplom\n", name="diplom.pdf")
            Document.objects.create(
                file=f, original_name="diplom.pdf", document_type=DocumentType.DIPLOMA,
                owner_type="employee", owner_id=emp.id, branch=emp.branch,
                mime_type="application/pdf", size_bytes=16, checksum="empdoc" + str(emp.id),
                scan_status="CLEAN", uploaded_by=self.owner)
            cnt += 1
        # yuklab olish auditi (tarix)
        from apps.documents.models import DocumentDownload
        dl = 0
        for doc in Document.objects.all()[:15]:
            for _ in range(R.randint(1, 2)):
                DocumentDownload.objects.create(
                    document=doc, user=self.owner, ip_address="172.18.0.1")
                dl += 1
        self.stdout.write(f"  documents: {cnt} hujjat, {dl} yuklab olish")

    # ─────────────────────────────────────────────────────────
    # §14.6 Ish haqi: xodim davomati, avans, maosh tarixi
    # ─────────────────────────────────────────────────────────
    def _seed_payroll(self):
        from apps.payroll.models import (
            AdvanceStatus, Salary, SalaryAdvance, SalaryStatus,
            StaffAttendance, StaffAttendanceStatus)

        att = adv = sal = 0
        # Oxirgi 30 kun xodim davomati
        for emp in self.employees:
            for i in range(30):
                day = timezone.localdate() - timedelta(days=i)
                if day.isoweekday() >= 6:  # dam olish
                    continue
                status = R.choices(
                    [StaffAttendanceStatus.PRESENT, StaffAttendanceStatus.ABSENT,
                     StaffAttendanceStatus.SICK, StaffAttendanceStatus.LEAVE],
                    weights=[85, 6, 5, 4])[0]
                hours = Decimal("8") if status == StaffAttendanceStatus.PRESENT else Decimal("0")
                _, c = StaffAttendance.objects.get_or_create(
                    employee=emp, work_date=day,
                    defaults={"status": status, "hours_worked": hours,
                              "check_in": time(9, 0) if hours else None,
                              "check_out": time(17, 0) if hours else None,
                              "branch": emp.branch, "marked_by": self.owner})
                if c:
                    att += 1

        # Oxirgi 2 oy maosh tarixi (calculated → approved → paid)
        for (y, m) in months_back(2)[:-1]:  # joriy oyni qoldiramiz
            for emp in self.employees:
                base = emp.base_salary or Decimal("2000000")
                bonus = Decimal(R.choice([0, 100000, 200000, 300000]))
                penalty = Decimal(R.choice([0, 0, 0, 50000]))
                tax = ((base + bonus - penalty) * (emp.tax_percent or Decimal("0")) / Decimal("100")).quantize(Decimal("0.01"))
                final = max(Decimal("0"), base + bonus - penalty - tax)
                s, c = Salary.objects.get_or_create(
                    employee=emp, period_month=m, period_year=y,
                    defaults={"branch": emp.branch, "base_amount": base, "other_bonus": bonus,
                              "penalty": penalty, "tax_amount": tax, "final_amount": final,
                              "status": SalaryStatus.PAID, "calculated_by": self.owner,
                              "approved_by": self.owner, "paid_by": self.owner,
                              "calculated_at": timezone.now(), "approved_at": timezone.now(),
                              "paid_at": timezone.now()})
                if c:
                    sal += 1
        # bir nechta avans
        for emp in R.sample(self.employees, min(4, len(self.employees))):
            SalaryAdvance.objects.create(
                employee=emp, amount=Decimal(R.choice([300000, 500000])),
                period_month=timezone.localdate().month, period_year=timezone.localdate().year,
                given_date=timezone.localdate() - timedelta(days=R.randint(2, 10)),
                reason="Zaruriyat", status=AdvanceStatus.PENDING, given_by=self.owner)
            adv += 1
        self.stdout.write(f"  payroll: {att} davomat, {sal} maosh, {adv} avans")

    # ─────────────────────────────────────────────────────────
    # KPI tarixi
    # ─────────────────────────────────────────────────────────
    def _seed_kpi(self):
        from apps.kpi.models import KPIRecord

        metrics = [("ATTENDANCE_RATE", "Davomat foizi", 90),
                   ("REPORT_COMPLETION", "Hisobot to'ldirish", 95),
                   ("PARENT_SATISFACTION", "Ota-ona mamnunligi", 85)]
        cnt = 0
        teachers = [e for e in self.employees if e.user.role in ("TEACHER", "ASSISTANT_TEACHER")] or self.employees
        for (y, m) in months_back(3):
            for emp in teachers:
                for code, name, tgt in metrics:
                    actual = Decimal(R.randint(70, 100))
                    score = min(Decimal("100"), (actual / tgt * 100).quantize(Decimal("0.01")))
                    _, c = KPIRecord.objects.get_or_create(
                        employee=emp, period_month=m, period_year=y, metric_code=code,
                        defaults={"metric_name": name, "target_value": tgt, "actual_value": actual,
                                  "score": score, "weight": Decimal("1"),
                                  "calculated_amount": (score * 2000).quantize(Decimal("0.01"))})
                    if c:
                        cnt += 1
        self.stdout.write(f"  kpi: {cnt} yozuv")

    # ─────────────────────────────────────────────────────────
    # §25 Yetkazish jurnali (SMS/Email tarixi)
    # ─────────────────────────────────────────────────────────
    def _seed_deliveries(self):
        from apps.integrations.models import DeliveryChannel, DeliveryLog, DeliveryStatus

        org = getattr(self.owner, "organization", None)
        cnt = 0
        parents = [s.parent for s in self.students if s.parent]
        for _ in range(40):
            p = R.choice(parents) if parents else None
            ch = R.choice([DeliveryChannel.SMS, DeliveryChannel.EMAIL])
            st = R.choices([DeliveryStatus.DELIVERED, DeliveryStatus.SENT, DeliveryStatus.FAILED],
                           weights=[70, 20, 10])[0]
            DeliveryLog.objects.create(
                channel=ch, provider="sandbox-sms" if ch == DeliveryChannel.SMS else "sandbox-email",
                recipient=(p.phone if p and ch == DeliveryChannel.SMS else "ota@example.com"),
                subject="" if ch == DeliveryChannel.SMS else "Bildirishnoma",
                body="Demo xabar: farzandingiz haqida ma'lumot.",
                status=st, is_sandbox=True, organization=org,
                provider_message_id="sb-" + str(R.randint(100000, 999999)),
                error="Raqam mavjud emas" if st == DeliveryStatus.FAILED else "")
            cnt += 1
        self.stdout.write(f"  integrations: {cnt} yetkazish jurnali")

    # ─────────────────────────────────────────────────────────
    # §8.2 Kunlik hisobot tarixi
    # ─────────────────────────────────────────────────────────
    def _seed_daily_reports(self):
        from apps.daily_reports.models import DailyReport, ReportStatus

        moods = ["HAPPY", "CALM", "TIRED", "SAD"]
        portions = ["FULL", "PARTIAL", "NONE"]
        cnt = 0
        sample = R.sample(self.students, min(15, len(self.students)))
        for st in sample:
            for i in range(1, 8):  # oxirgi 7 kun
                day = timezone.localdate() - timedelta(days=i)
                if day.isoweekday() >= 6:
                    continue
                if DailyReport.objects.filter(student=st, report_date=day).exists():
                    continue
                status = R.choices(
                    [ReportStatus.SENT, ReportStatus.VIEWED, ReportStatus.COMMENTED],
                    weights=[40, 40, 20])[0]
                DailyReport.objects.create(
                    student=st, group=st.group, branch=st.branch, report_date=day,
                    mood=R.choice(moods), activity_level=R.randint(3, 5),
                    breakfast=R.choice(portions), lunch=R.choice(portions),
                    water_glasses=R.randint(2, 5), sleep_start=time(13, 0), sleep_end=time(14, 30),
                    sleep_quality="GOOD", activities="Rasm chizdi, o'yin o'ynadi",
                    learned_topic=R.choice(["Ranglar", "Sanoq", "Hayvonlar", "Harflar"]),
                    temperature=Decimal("36.6"), recommendation="Ko'proq suv bering",
                    status=status, created_by=self.owner, sent_at=timezone.now(),
                    parent_comment=("Rahmat!" if status == ReportStatus.COMMENTED else ""))
                cnt += 1
        self.stdout.write(f"  daily_reports: {cnt} hisobot")

    # ─────────────────────────────────────────────────────────
    # §12 Davomat tarixi — guruh jadval kunlari bo'yicha kunlik
    # ─────────────────────────────────────────────────────────
    def _seed_attendance(self):
        from apps.attendance.models import Attendance, AttendanceStatus
        from apps.groups.models import GroupSchedule

        # Har guruhning dars kunlari (haftaning kunlari)
        sched_days = {}
        for gs in GroupSchedule.objects.all():
            sched_days.setdefault(gs.group_id, set()).add(gs.weekday)

        # Asosan "Keldi"; ozgina kechikish/kasal/sababli/kelmadi
        statuses = (
            [AttendanceStatus.PRESENT] * 80 + [AttendanceStatus.LATE] * 5 +
            [AttendanceStatus.SICK] * 5 + [AttendanceStatus.EXCUSED] * 5 +
            [AttendanceStatus.ABSENT] * 5
        )
        today = timezone.localdate()
        days = 60  # oxirgi ~2 oy
        cnt = 0
        for st in self.students:
            if not st.group_id or not st.branch_id:
                continue
            gdays = sched_days.get(st.group_id)
            if not gdays:
                continue
            teacher = st.group.teacher if st.group else None
            for i in range(1, days + 1):
                day = today - timedelta(days=i)
                if day.isoweekday() not in gdays:
                    continue
                if st.enrollment_date and day < st.enrollment_date:
                    continue
                if Attendance.objects.filter(student=st, lesson_date=day).exists():
                    continue
                status = R.choice(statuses)
                reason = ""
                if status in (AttendanceStatus.SICK, AttendanceStatus.EXCUSED):
                    reason = R.choice(["Shamollash", "Oilaviy sabab", "Shifokorda", "Ta'til"])
                Attendance.objects.create(
                    student=st, group=st.group, branch=st.branch, teacher=teacher,
                    lesson_date=day, status=status, reason=reason, marked_by=self.owner,
                )
                cnt += 1
        self.stdout.write(f"  attendance: {cnt} yozuv")

    # ─────────────────────────────────────────────────────────
    # §14.5 Xarajat tarixi
    # ─────────────────────────────────────────────────────────
    def _seed_expenses(self):
        from apps.expenses.models import Expense, ExpenseCategory, ExpenseStatus

        cats = [(ExpenseCategory.RENT, 3000000, 5000000), (ExpenseCategory.UTILITIES, 400000, 900000),
                (ExpenseCategory.FOOD, 1500000, 3000000), (ExpenseCategory.MARKETING, 500000, 2000000),
                (ExpenseCategory.INTERNET, 150000, 300000), (ExpenseCategory.REPAIR, 200000, 1500000),
                (ExpenseCategory.EQUIPMENT, 500000, 4000000)]
        cnt = 0
        for (y, m) in months_back(4):
            for br in self.branches:
                for cat, lo, hi in R.sample(cats, R.randint(3, 5)):
                    Expense.objects.create(
                        branch=br, category=cat, amount=Decimal(R.randint(lo, hi)),
                        date=date(y, m, R.randint(1, 27)),
                        description=f"{cat.label} to'lovi",
                        status=ExpenseStatus.PAID, vendor=R.choice(["Uzbektelecom", "Korzinka", "Bozor", "Ta'minotchi MChJ"]),
                        created_by=self.owner, approved_by=self.owner, approved_at=timezone.now(),
                        paid_by=self.owner, paid_at=timezone.now())
                    cnt += 1
        self.stdout.write(f"  expenses: {cnt} xarajat")

    # ─────────────────────────────────────────────────────────
    # Bildirishnoma tarixi
    # ─────────────────────────────────────────────────────────
    def _seed_notifications(self):
        from apps.notifications.models import (
            Notification, NotificationChannel, NotificationStatus, NotificationType)

        templates = [
            (NotificationType.PAYMENT_RECEIPT, "To'lov qabul qilindi", "To'lovingiz uchun rahmat."),
            (NotificationType.DAILY_REPORT, "Kunlik hisobot", "Farzandingiz uchun kunlik hisobot tayyor."),
            (NotificationType.DEBT_REMINDER, "Qarz eslatmasi", "Iltimos, oylik to'lovni amalga oshiring."),
            (NotificationType.ATTENDANCE_MARKED, "Davomat", "Farzandingiz bugun bog'chaga keldi."),
        ]
        cnt = 0
        parent_users = [s.parent.user for s in self.students if s.parent and s.parent.user_id]
        for u in set(parent_users):
            for _ in range(R.randint(2, 5)):
                nt, title, msg = R.choice(templates)
                read = R.random() < 0.6
                Notification.objects.create(
                    user=u, title=title, message=msg, notification_type=nt,
                    channel=NotificationChannel.SYSTEM,
                    status=NotificationStatus.SENT, sent_at=timezone.now(),
                    read_at=timezone.now() if read else None)
                cnt += 1
        self.stdout.write(f"  notifications: {cnt} bildirishnoma")

    # ─────────────────────────────────────────────────────────
    # §13 Lead voronkasi tarixi
    # ─────────────────────────────────────────────────────────
    def _seed_leads(self):
        from apps.leads.models import Lead, LeadStatus, LeadStatusHistory, LeadSource

        stages = ["NEW", "CONTACTED", "MEETING_SCHEDULED", "VISITED", "TRIAL_SCHEDULED",
                  "TRIAL_ATTENDED", "DOCS_PENDING", "CONTRACT_READY", "PAYMENT_PENDING"]
        lost = ["NO_ANSWER", "PRICE_MISMATCH", "CHOSE_OTHER", "REJECTED"]
        names = ["Aziz", "Malika", "Jasur", "Nilufar", "Sardor", "Zarina", "Bekzod", "Dilnoza",
                 "Otabek", "Kamola", "Rustam", "Sevara"]
        cnt = 0
        for i in range(18):
            is_lost = R.random() < 0.3
            status = R.choice(lost) if is_lost else R.choice(stages)
            br = R.choice(self.branches)
            fn = R.choice(names)
            lead = Lead.objects.create(
                first_name=fn, last_name="", phone=f"+99893{R.randint(1000000, 9999999)}",
                parent_name=f"{fn} ota-onasi", child_name=fn, branch=br,
                source=R.choice(LeadSource.values), status=status,
                expected_start_date=timezone.localdate() + timedelta(days=R.randint(5, 40)),
                lost_reason=("Narx qimmat" if is_lost else ""))
            # tarix: NEW dan joriy statusgacha
            path = ["NEW"]
            if status in stages:
                path = stages[: stages.index(status) + 1]
            elif status in lost:
                path = ["NEW", "CONTACTED", status]
            prev = ""
            for s in path:
                LeadStatusHistory.objects.create(
                    lead=lead, old_status=prev, new_status=s, changed_by=self.owner,
                    comment=f"{s} bosqichiga o'tdi")
                prev = s
            cnt += 1
        self.stdout.write(f"  leads: {cnt} lead (tarix bilan)")

    # ─────────────────────────────────────────────────────────
    # Telegram profillar + bot loglari
    # ─────────────────────────────────────────────────────────
    def _seed_telegram(self):
        from apps.telegram_bot.models import BotCommandLog, TelegramProfile

        cnt = log = 0
        parent_users = [s.parent.user for s in self.students if s.parent and s.parent.user_id]
        for u in list(set(parent_users))[:10]:
            tid = R.randint(100000000, 999999999)
            _, c = TelegramProfile.objects.get_or_create(
                user=u, defaults={"telegram_id": tid, "username": "user" + str(u.id),
                                  "first_name": u.first_name, "phone": u.phone,
                                  "last_seen_at": timezone.now()})
            if c:
                cnt += 1
                for cmd in R.sample(["/start", "/status", "/help", "/link"], R.randint(1, 3)):
                    BotCommandLog.objects.create(telegram_id=tid, command=cmd, success=True)
                    log += 1
        self.stdout.write(f"  telegram: {cnt} profil, {log} bot log")

    # ─────────────────────────────────────────────────────────
    # §21 AI suhbat demo
    # ─────────────────────────────────────────────────────────
    def _seed_ai(self):
        from apps.ai_assistant.models import Conversation, Message, MessageRole

        if not self.owner:
            return
        conv = Conversation.objects.create(user=self.owner, title="Qaysi filialda qarzdorlik ko'p?")
        Message.objects.create(conversation=conv, role=MessageRole.USER,
                               content="Qaysi filialda qarzdorlik eng ko'p?")
        Message.objects.create(
            conversation=conv, role=MessageRole.ASSISTANT,
            content="Eng ko'p qarzdorlik hozirgi ma'lumotlar bo'yicha hisoblandi.",
            tool_used="debt_by_branch", sources=["Hisob-fakturalar (ochiq)"],
            period="Joriy holat", method_note="Ochiq hisob-fakturalar qoldig'i jamlandi.",
            engine="mock")
        # tasdiq kutayotgan amal demo (daraja 2)
        from apps.ai_assistant.models import ActionStatus, PendingAction
        PendingAction.objects.create(
            user=self.owner, action_type="notify_absentee_parents", level=2,
            description="3 ta ota-onaga davomat xabarnomasini yuborish",
            preview={"message": "Farzandingiz bugun kelmadi.", "count": 3},
            payload={"recipient_user_ids": [], "message": "Farzandingiz bugun kelmadi."},
            status=ActionStatus.PENDING)
        self.stdout.write("  ai: 1 demo suhbat, 1 tasdiq amali")

    # ─────────────────────────────────────────────────────────
    # Gateway webhook tarixi
    # ─────────────────────────────────────────────────────────
    def _seed_gateway_webhooks(self):
        from apps.gateway.models import PaymentTransaction, WebhookEvent

        cnt = 0
        for txn in PaymentTransaction.objects.all()[:10]:
            _, c = WebhookEvent.objects.get_or_create(
                provider=txn.provider, event_id="evt-" + str(txn.id),
                defaults={"transaction": txn, "payload": {"order_id": txn.order_id, "event": "paid"},
                          "processed": True, "result_note": "To'lov qabul qilindi"})
            if c:
                cnt += 1
        self.stdout.write(f"  gateway: {cnt} webhook hodisasi")

    # ─────────────────────────────────────────────────────────
    def _wipe(self):
        from apps.billing.models import Invoice, InvoiceLine, StudentService, StudentTariff, Tariff, ExtraService
        from apps.meals.models import DailyMenu, Dish, MenuItem
        from apps.health.models import MedicationAdministration, MedicationOrder, Vaccination
        from apps.documents.models import Document, DocumentDownload
        from apps.payroll.models import Salary, SalaryAdvance, StaffAttendance
        from apps.kpi.models import KPIRecord
        from apps.integrations.models import DeliveryLog
        from apps.daily_reports.models import DailyReport
        from apps.attendance.models import Attendance
        from apps.ai_assistant.models import Conversation
        from apps.telegram_bot.models import BotCommandLog, TelegramProfile

        for M in [InvoiceLine, MenuItem, DocumentDownload, MedicationAdministration]:
            M.objects.all().delete()
        for M in [StudentService, StudentTariff, Vaccination, MedicationOrder, Document, Salary,
                  SalaryAdvance, StaffAttendance, KPIRecord, DeliveryLog, DailyReport, Attendance,
                  BotCommandLog, TelegramProfile, Conversation, DailyMenu, Dish]:
            M.objects.all().delete()
        self.stdout.write(self.style.WARNING("  demo tarix tozalandi"))

    def _summary(self):
        from django.apps import apps
        interesting = {
            "billing.Invoice", "billing.Tariff", "meals.DailyMenu", "meals.Dish",
            "health.Vaccination", "health.MedicationOrder", "documents.Document",
            "payroll.Salary", "payroll.StaffAttendance", "kpi.KPIRecord",
            "integrations.DeliveryLog", "daily_reports.DailyReport", "expenses.Expense",
            "notifications.Notification", "leads.Lead", "telegram_bot.TelegramProfile",
            "attendance.Attendance",
        }
        self.stdout.write("\nJadval holati:")
        for m in apps.get_models():
            key = f"{m._meta.app_label}.{m._meta.object_name}"
            if key in interesting:
                self.stdout.write(f"  {key:34} {m.objects.count()}")
