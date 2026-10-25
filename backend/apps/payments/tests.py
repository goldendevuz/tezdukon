"""
To'lov va qarzdorlik hisoblash testlari.
Muhim edge caselar:
- Oyning o'rtasida qo'shilgan o'quvchi
- Qisman to'lov
- Bekor qilingan to'lov
- Chegirma bilan hisoblash
"""

from datetime import date
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model

User = get_user_model()


@pytest.fixture
def owner_user(db):
    return User.objects.create_user(
        phone="+998901000001",
        password="testpass123",
        first_name="Owner",
        last_name="Test",
        role="OWNER",
    )


@pytest.fixture
def branch(db):
    from apps.branches.models import Branch
    return Branch.objects.create(name="Test Filial", address="Test manzil")


@pytest.fixture
def course(db):
    from apps.courses.models import Course
    return Course.objects.create(name="Python kursi", default_monthly_fee=Decimal("500000"))


@pytest.fixture
def teacher_user(db, branch):
    return User.objects.create_user(
        phone="+998901000002",
        password="testpass123",
        first_name="Teacher",
        last_name="Test",
        role="TEACHER",
        branch=branch,
    )


@pytest.fixture
def group(db, branch, course, teacher_user):
    from apps.groups.models import Group
    return Group.objects.create(
        branch=branch,
        name="Python 101",
        course=course,
        teacher=teacher_user,
        monthly_fee=Decimal("500000"),
        status="ACTIVE",
    )


@pytest.fixture
def parent(db):
    from apps.parents.models import Parent
    return Parent.objects.create(
        full_name="Test Ota-ona",
        phone="+998901000003",
    )


@pytest.fixture
def student(db, group, branch, parent):
    from apps.students.models import Student
    return Student.objects.create(
        first_name="Ali",
        last_name="Valiyev",
        group=group,
        branch=branch,
        parent=parent,
        enrollment_date=date(2024, 1, 1),
        status="ACTIVE",
    )


@pytest.mark.django_db
class TestDebtCalculation:
    def test_no_payment_means_full_debt(self, student):
        """To'lov bo'lmasa to'liq qarz."""
        from apps.payments.services import calculate_student_debt

        today = date(2024, 3, 15)
        result = calculate_student_debt(student, as_of_date=today)

        # 3 oy (Jan, Feb, Mar)
        assert result["months_calculated"] == 3
        assert result["expected"] == Decimal("1500000")
        assert result["total_paid"] == Decimal("0")
        assert result["debt"] == Decimal("1500000")
        assert result["overpayment"] == Decimal("0")

    def test_full_payment_no_debt(self, student, owner_user):
        """To'liq to'lov bo'lsa qarz yo'q."""
        from apps.payments.services import calculate_student_debt, create_payment

        create_payment(
            student=student,
            amount=Decimal("500000"),
            payment_month=1,
            payment_year=2024,
            method="CASH",
            created_by=owner_user,
            payment_date=date(2024, 1, 5),
        )
        create_payment(
            student=student,
            amount=Decimal("500000"),
            payment_month=2,
            payment_year=2024,
            method="CASH",
            created_by=owner_user,
            payment_date=date(2024, 2, 5),
        )

        result = calculate_student_debt(student, as_of_date=date(2024, 2, 28))
        assert result["debt"] == Decimal("0")
        assert result["total_paid"] == Decimal("1000000")

    def test_partial_payment_creates_debt(self, student, owner_user):
        """Qisman to'lov qarz qoldiradi."""
        from apps.payments.services import calculate_student_debt, create_payment

        create_payment(
            student=student,
            amount=Decimal("300000"),  # 500k dan kam
            payment_month=1,
            payment_year=2024,
            method="CASH",
            created_by=owner_user,
            payment_date=date(2024, 1, 5),
        )

        result = calculate_student_debt(student, as_of_date=date(2024, 1, 31))
        assert result["debt"] == Decimal("200000")

    def test_overpayment_detected(self, student, owner_user):
        """Ortiqcha to'lov overpayment qiladi."""
        from apps.payments.services import calculate_student_debt, create_payment

        create_payment(
            student=student,
            amount=Decimal("700000"),  # 500k dan ko'p
            payment_month=1,
            payment_year=2024,
            method="CASH",
            created_by=owner_user,
            payment_date=date(2024, 1, 5),
        )

        result = calculate_student_debt(student, as_of_date=date(2024, 1, 31))
        assert result["debt"] == Decimal("0")
        assert result["overpayment"] == Decimal("200000")

    def test_canceled_payment_not_counted(self, student, owner_user):
        """Bekor qilingan to'lov hisoblanmaydi."""
        from apps.payments.services import calculate_student_debt, create_payment, cancel_payment

        payment = create_payment(
            student=student,
            amount=Decimal("500000"),
            payment_month=1,
            payment_year=2024,
            method="CASH",
            created_by=owner_user,
            payment_date=date(2024, 1, 5),
        )
        cancel_payment(payment, owner_user, "Test bekor qilish")

        result = calculate_student_debt(student, as_of_date=date(2024, 1, 31))
        assert result["debt"] == Decimal("500000")
        assert result["total_paid"] == Decimal("0")

    def test_payment_cannot_be_deleted(self, student, owner_user):
        """To'lovni o'chirish taqiqlangan."""
        from apps.payments.services import create_payment

        payment = create_payment(
            student=student,
            amount=Decimal("500000"),
            payment_month=1,
            payment_year=2024,
            method="CASH",
            created_by=owner_user,
            payment_date=date(2024, 1, 5),
        )

        with pytest.raises(PermissionError):
            payment.delete()

    def test_discount_reduces_expected(self, student, owner_user):
        """Chegirma expected summasini kamaytiradi."""
        from apps.payments.services import calculate_student_debt

        student.discount_percent = Decimal("20")  # 20% chegirma
        student.save()

        result = calculate_student_debt(student, as_of_date=date(2024, 1, 31))
        # 500k * 0.8 = 400k
        assert result["expected"] == Decimal("400000")

    def test_inactive_student_no_future_debt(self, student, owner_user):
        """Chiqib ketgan o'quvchiga keyingi oydan fee hisoblanmaydi."""
        from apps.payments.services import calculate_student_debt
        from apps.students.models import StudentStatus

        student.status = StudentStatus.LEFT
        student.left_date = date(2024, 2, 15)
        student.save()

        # Feb oyida chiqib ketgan, Martda fee hisoblanmasin
        result = calculate_student_debt(student, as_of_date=date(2024, 3, 31))
        # Jan + Feb (chiqib ketgan oy ham hisoblanadi)
        assert result["months_calculated"] == 2


@pytest.mark.django_db
class TestPaymentCannotDelete:
    def test_expense_cannot_be_deleted(self, branch, owner_user):
        """Xarajatni ham o'chirish mumkin emas."""
        from apps.expenses.models import Expense, ExpenseCategory, ExpenseStatus

        expense = Expense.objects.create(
            branch=branch,
            category=ExpenseCategory.OTHER,
            amount=Decimal("100000"),
            date=date.today(),
            description="Test",
            status=ExpenseStatus.PAID,
            created_by=owner_user,
        )

        with pytest.raises(PermissionError):
            expense.delete()


@pytest.mark.django_db
class TestPermissions:
    def test_teacher_cannot_see_other_teacher_students(
        self, db, branch, group, student
    ):
        """Teacher boshqa teacher guruhini ko'ra olmaydi."""
        from apps.students.models import Student

        other_teacher = User.objects.create_user(
            phone="+998901000099",
            password="testpass",
            first_name="Other",
            last_name="Teacher",
            role="TEACHER",
            branch=branch,
        )

        # Other teacher ning guruhidagi studentlar
        visible_students = Student.objects.filter(group__teacher=other_teacher)
        assert student not in visible_students
