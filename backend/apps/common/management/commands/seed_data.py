"""
Demo ma'lumotlar yaratadi: filiallar, kurslar, guruhlar, ustozlar, o'quvchilar, to'lovlar.
Foydalanish: docker compose exec backend python manage.py seed_data
"""
import random
import uuid
from datetime import date, timedelta
from decimal import Decimal

from django.core.management.base import BaseCommand
from django.db import transaction


FIRST_NAMES_M = ["Jasur", "Bobur", "Sherzod", "Ulugbek", "Dilshod", "Nodir", "Akbar", "Zafar", "Sardor", "Behruz"]
FIRST_NAMES_F = ["Malika", "Nilufar", "Zulfiya", "Shahlo", "Feruza", "Dildora", "Maftuna", "Gulnora", "Barno", "Nargiza"]
LAST_NAMES = ["Karimov", "Rahimov", "Toshmatov", "Yusupov", "Mirzayev", "Abdullayev", "Qodirov", "Holiqov", "Nazarov", "Ergashev"]


def rand_phone():
    return f"+9989{random.randint(10, 99)}{random.randint(1000000, 9999999)}"


def rand_date_in_past(days_back=365):
    return date.today() - timedelta(days=random.randint(1, days_back))


class Command(BaseCommand):
    help = "Demo ma'lumotlar yaratadi"

    def add_arguments(self, parser):
        parser.add_argument("--clear", action="store_true", help="Mavjud demo ma'lumotlarni o'chiradi")

    @transaction.atomic
    def handle(self, *args, **options):
        from apps.branches.models import Branch, BranchStatus
        from apps.courses.models import Course
        from apps.groups.models import Group, GroupSchedule, GroupStatus
        from apps.scheduling.models import Room
        from apps.students.models import Student, StudentStatus
        from apps.payments.models import Payment, PaymentMethod, PaymentStatus
        from apps.employees.models import Employee, EmployeeStatus, SalaryType
        from apps.users.models import User, UserRole

        if options["clear"]:
            from apps.expenses.models import Expense
            from apps.attendance.models import Attendance
            self.stdout.write("O'chirish...")
            # PROTECT FK bilan bog'langan tarixni avval o'chiramiz (aks holda Student/Branch o'chmaydi)
            from apps.health.models import MedicationAdministration, MedicationOrder
            from apps.billing.models import Invoice, InvoiceLine
            from apps.gateway.models import PaymentTransaction
            from apps.payroll.models import Salary, SalaryAdvance, StaffAttendance
            MedicationAdministration.objects.all().delete()
            MedicationOrder.objects.all().delete()
            PaymentTransaction.objects.all().delete()  # Invoice'ni PROTECT qiladi — avval
            InvoiceLine.objects.all().delete()
            Invoice.objects.all().delete()
            StaffAttendance.objects.all().delete()
            SalaryAdvance.objects.all().delete()
            Salary.objects.all().delete()  # Employee'ni PROTECT qiladi
            Payment.objects.all().delete()
            Attendance.objects.all().delete()
            Student.objects.all().delete()
            GroupSchedule.objects.all().delete()
            Group.objects.all().delete()
            Expense.objects.all().delete()
            Employee.objects.all().delete()
            Branch.objects.all().delete()
            Course.objects.all().delete()
            User.objects.filter(role__in=[
                UserRole.TEACHER, UserRole.ACCOUNTANT, UserRole.RECEPTIONIST,
                UserRole.NURSE, UserRole.COOK,
            ]).delete()
            self.stdout.write(self.style.SUCCESS("O'chirildi."))

        # ---- KURSLAR (bog'cha yosh guruhlari + qo'shimcha mashg'ulotlar) ----
        # Har bir yosh guruhi = alohida dastur (2, 3, 4, 5 yosh). Oylik to'lov yoshga qarab.
        course_data = [
            ("Erta rivojlanish (2 yosh)", 1_200_000, 12),
            ("Kichik guruh (3 yosh)", 1_400_000, 12),
            ("O'rta guruh (4 yosh)", 1_600_000, 12),
            ("Maktabga tayyorlov (5 yosh)", 1_800_000, 12),
            ("Ingliz tili (bolalar)", 500_000, 9),
            ("Musiqa va ijodkorlik", 400_000, 9),
        ]
        courses = {}
        for name, fee, dur in course_data:
            c, _ = Course.objects.get_or_create(
                name=name,
                defaults={"default_monthly_fee": fee, "duration_months": dur, "is_active": True}
            )
            courses[name] = c
        self.stdout.write(f"Kurslar: {len(courses)} ta")

        # ---- FILIALLAR ----
        branch_data = [
            ("Chilonzor filiali", "Chilonzor tumani"),
            ("Yunusobod filiali", "Yunusobod tumani"),
        ]
        branches = []
        for name, addr in branch_data:
            b, _ = Branch.objects.get_or_create(
                name=name,
                defaults={"address": addr, "status": BranchStatus.ACTIVE}
            )
            branches.append(b)
        self.stdout.write(f"Filiallar: {len(branches)} ta")

        # ---- XONALAR (konflikt tekshiruvi uchun) ----
        room_defs = [("1-guruh xonasi", 20), ("2-guruh xonasi", 20), ("3-guruh xonasi", 22),
                     ("4-guruh xonasi", 18), ("Umumiy zal", 40), ("Musiqa xonasi", 15)]
        rooms = {}  # (branch_id, name) -> Room
        for b in branches:
            for rname, cap in room_defs:
                r, _ = Room.objects.get_or_create(
                    branch=b, name=rname, defaults={"capacity": cap, "floor": "1", "is_active": True}
                )
                rooms[(b.id, rname)] = r
        self.stdout.write(f"Xonalar: {len(rooms)} ta")

        # ---- TARBIYACHILAR ----
        teacher_data = [
            ("Nilufar", "Karimova", UserRole.TEACHER, "Tarbiyachi", 2_500_000, SalaryType.FIXED),
            ("Sevara", "Yusupova", UserRole.TEACHER, "Tarbiyachi", 2_400_000, SalaryType.FIXED),
            ("Dilnoza", "Rahimova", UserRole.TEACHER, "Tarbiyachi", 2_400_000, SalaryType.FIXED),
            ("Kamola", "Saidova", UserRole.TEACHER, "Katta tarbiyachi", 2_800_000, SalaryType.FIXED),
            ("Aziza", "Tosheva", UserRole.TEACHER, "Ingliz tili tarbiyachisi", 2_200_000, SalaryType.FIXED),
            ("Gulbahor", "Ismoilova", UserRole.TEACHER, "Musiqa rahbari", 2_000_000, SalaryType.FIXED),
        ]
        teachers = []
        for fname, lname, role, pos, salary, stype in teacher_data:
            phone = rand_phone()
            user, _ = User.objects.get_or_create(
                phone=phone,
                defaults={
                    "first_name": fname,
                    "last_name": lname,
                    "role": role,
                    "branch": random.choice(branches),
                    "is_active": True,
                }
            )
            if _:
                user.set_password("Teacher123!")
                user.save()
            emp, _ = Employee.objects.get_or_create(
                user=user,
                defaults={
                    "branch": random.choice(branches),
                    "position": pos,
                    "hire_date": rand_date_in_past(500),
                    "status": EmployeeStatus.ACTIVE,
                    "salary_type": stype,
                    "base_salary": salary,
                }
            )
            teachers.append(user)
        self.stdout.write(f"Ustozlar: {len(teachers)} ta")

        # ---- BOSHQA XODIMLAR ----
        staff_data = [
            ("Zulfiya", "Hamidova", UserRole.ACCOUNTANT, "Bosh hisobchi", 1_800_000),
            ("Bahodir", "Normatov", UserRole.RECEPTIONIST, "Qabul xodimi", 1_200_000),
            ("Feruza", "Rashidova", UserRole.NURSE, "Hamshira", 1_500_000),
            ("Oygul", "Sattorova", UserRole.COOK, "Oshpaz", 1_400_000),
        ]
        for fname, lname, role, pos, salary in staff_data:
            phone = rand_phone()
            user, _ = User.objects.get_or_create(
                phone=phone,
                defaults={
                    "first_name": fname,
                    "last_name": lname,
                    "role": role,
                    "branch": random.choice(branches),
                    "is_active": True,
                }
            )
            if _:
                user.set_password("Staff123!")
                user.save()
            Employee.objects.get_or_create(
                user=user,
                defaults={
                    "branch": random.choice(branches),
                    "position": pos,
                    "hire_date": rand_date_in_past(400),
                    "status": EmployeeStatus.ACTIVE,
                    "salary_type": SalaryType.FIXED,
                    "base_salary": salary,
                }
            )
        self.stdout.write("Xodimlar yaratildi")

        # ---- GURUHLAR (bog'cha yosh guruhlari, kunlik: Dush–Juma) ----
        def full_day(room):
            """Bog'cha kunlik jadvali — Dushanbadan Jumagacha, to'liq kun."""
            return [(d, "08:00", "18:00", room) for d in range(1, 6)]

        # (nom, kurs, tarbiyachi, filial, oylik, yosh, xona)
        group_defs = [
            # Chilonzor filiali
            ("Quyoncha (2 yosh)",   courses["Erta rivojlanish (2 yosh)"],    teachers[0], branches[0], 1_200_000, 2, "1-guruh xonasi"),
            ("Kapalak (3 yosh)",    courses["Kichik guruh (3 yosh)"],        teachers[1], branches[0], 1_400_000, 3, "2-guruh xonasi"),
            ("Asalari (4 yosh)",    courses["O'rta guruh (4 yosh)"],         teachers[2], branches[0], 1_600_000, 4, "3-guruh xonasi"),
            ("Yulduzcha (5 yosh)",  courses["Maktabga tayyorlov (5 yosh)"],  teachers[3], branches[0], 1_800_000, 5, "4-guruh xonasi"),
            # Yunusobod filiali
            ("Chumchuq (2 yosh)",   courses["Erta rivojlanish (2 yosh)"],    teachers[1], branches[1], 1_200_000, 2, "1-guruh xonasi"),
            ("Ninachi (3 yosh)",    courses["Kichik guruh (3 yosh)"],        teachers[2], branches[1], 1_400_000, 3, "2-guruh xonasi"),
            ("Boychechak (4 yosh)", courses["O'rta guruh (4 yosh)"],         teachers[4], branches[1], 1_600_000, 4, "3-guruh xonasi"),
            ("Bilimdon (5 yosh)",   courses["Maktabga tayyorlov (5 yosh)"],  teachers[3], branches[1], 1_800_000, 5, "4-guruh xonasi"),
        ]

        groups = []
        group_age = {}  # guruh -> yosh (o'quvchi tug'ilgan sanasini moslash uchun)
        for name, course, teacher, branch, fee, age, room in group_defs:
            sched_list = full_day(room)
            g, created = Group.objects.get_or_create(
                name=name,
                defaults={
                    "branch": branch,
                    "course": course,
                    "teacher": teacher,
                    "monthly_fee": fee,
                    "capacity": random.randint(15, 22),
                    "start_date": rand_date_in_past(300),
                    "status": GroupStatus.ACTIVE,
                    "room": room,
                }
            )
            if created:
                for weekday, st, et, r in sched_list:
                    GroupSchedule.objects.get_or_create(
                        group=g,
                        weekday=weekday,
                        defaults={"start_time": st, "end_time": et, "room": r,
                                  "room_ref": rooms.get((branch.id, r)), "effective_from": date.today()}
                    )
            groups.append(g)
            group_age[g.id] = age
        self.stdout.write(f"Guruhlar: {len(groups)} ta")

        # ---- O'QUVCHILAR ----
        statuses_weighted = (
            [StudentStatus.ACTIVE] * 15 +
            [StudentStatus.TRIAL] * 4 +
            [StudentStatus.PAUSED] * 2 +
            [StudentStatus.LEFT] * 2 +
            [StudentStatus.GRADUATED] * 1
        )
        discounts = [0, 0, 0, 0, 10, 15, 20, 25, 50, 100]  # 0% is most common

        def birth_date_for_age(age):
            """Yoshga mos tug'ilgan sana — bugundan `age` yil oldin, ±11 oy tarqalgan."""
            today = date.today()
            base = date(today.year - age, today.month, min(today.day, 28))
            return base - timedelta(days=random.randint(0, 330))

        students = []
        # Har guruhni sig'imining ~80–95% gacha to'ldiramiz (yoshga mos, asosan faol)
        for group in groups:
            age = group_age[group.id]
            cap = group.capacity or 18
            target = max(6, round(cap * random.uniform(0.80, 0.95)))
            for _ in range(target):
                fname = random.choice(FIRST_NAMES_M + FIRST_NAMES_F)
                gender = "M" if fname in FIRST_NAMES_M else "F"
                # 88% faol, 12% sinov — ikkalasi ham guruh to'ldirilganligini oshiradi
                status = StudentStatus.TRIAL if random.random() < 0.12 else StudentStatus.ACTIVE
                s = Student.objects.create(
                    first_name=fname,
                    last_name=random.choice(LAST_NAMES),
                    middle_name=random.choice(FIRST_NAMES_M),
                    branch=group.branch,
                    phone=rand_phone(),
                    gender=gender,
                    birth_date=birth_date_for_age(age),
                    group=group,
                    status=status,
                    enrollment_date=rand_date_in_past(400),
                    discount_percent=Decimal(str(random.choice(discounts))),
                )
                students.append(s)

        # Ketgan/bitirgan/to'xtatilgan bolalar — churn va to'lov tarixi uchun (occupancy'ni oshirmaydi)
        for _ in range(16):
            group = random.choice(groups)
            age = group_age[group.id]
            fname = random.choice(FIRST_NAMES_M + FIRST_NAMES_F)
            gender = "M" if fname in FIRST_NAMES_M else "F"
            status = random.choice([StudentStatus.LEFT, StudentStatus.LEFT, StudentStatus.GRADUATED, StudentStatus.PAUSED])
            left = rand_date_in_past(120) if status == StudentStatus.LEFT else None
            s = Student.objects.create(
                first_name=fname,
                last_name=random.choice(LAST_NAMES),
                middle_name=random.choice(FIRST_NAMES_M),
                branch=group.branch,
                phone=rand_phone(),
                gender=gender,
                birth_date=birth_date_for_age(age),
                group=group,
                status=status,
                enrollment_date=rand_date_in_past(500),
                left_date=left,
                discount_percent=Decimal(str(random.choice(discounts))),
            )
            students.append(s)

        self.stdout.write(f"O'quvchilar: {len(students)} ta — guruhlar to'ldirildi (2–5 yosh)")

        # ---- TO'LOVLAR ----
        admin_user = User.objects.filter(role__in=[UserRole.OWNER, UserRole.SUPER_ADMIN]).first()
        if not admin_user:
            admin_user = User.objects.filter(is_superuser=True).first()

        methods = [PaymentMethod.CASH, PaymentMethod.CARD, PaymentMethod.CLICK, PaymentMethod.PAYME]
        payment_count = 0
        for student in students:
            if student.status in (StudentStatus.LEFT, StudentStatus.GRADUATED):
                months_back = random.randint(3, 8)
            elif student.status == StudentStatus.PAUSED:
                months_back = random.randint(1, 3)
            elif student.status == StudentStatus.TRIAL:
                months_back = 0  # No payments for trial
            else:
                months_back = random.randint(2, 6)

            enroll_date = student.enrollment_date or date.today() - timedelta(days=180)
            for m in range(months_back):
                pay_date = enroll_date + timedelta(days=30 * m + random.randint(0, 10))
                if pay_date > date.today():
                    break
                pay_month = pay_date.month
                pay_year = pay_date.year

                # Skip if already exists
                if Payment.objects.filter(student=student, payment_month=pay_month, payment_year=pay_year, status=PaymentStatus.CONFIRMED).exists():
                    continue

                fee = student.group.monthly_fee if student.group else Decimal("500000")
                discount_mult = Decimal("1") - (student.discount_percent / Decimal("100"))
                amount = fee * discount_mult

                # Some students overpay, some underpay
                variance = random.choice([1.0, 1.0, 1.0, 0.5, 1.2])
                amount = round(amount * Decimal(str(variance)), -3)

                Payment.objects.create(
                    student=student,
                    branch=student.branch,
                    group=student.group,
                    amount=amount,
                    payment_month=pay_month,
                    payment_year=pay_year,
                    payment_date=pay_date,
                    method=random.choice(methods),
                    status=PaymentStatus.CONFIRMED,
                    created_by=admin_user,
                    receipt_number=f"SEED-{student.id}-{pay_year}{pay_month:02d}-{uuid.uuid4().hex[:6].upper()}",
                )
                payment_count += 1

        self.stdout.write(f"To'lovlar: {payment_count} ta")
        self.stdout.write(self.style.SUCCESS("\nDemo ma'lumotlar muvaffaqiyatli yaratildi!"))
        self.stdout.write("\nUstoz loginlari: telefon raqami, parol: Teacher123!")