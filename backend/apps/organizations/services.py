"""
§2.2 Tashkilot servislari — foydalanish statistikasi, limit tekshiruvi, onboarding.
"""

from django.db import transaction
from django.utils.text import slugify
from rest_framework.exceptions import ValidationError

from apps.organizations.models import Organization


def get_usage(org: Organization) -> dict:
    """Tashkilotning joriy foydalanishi va limitlari."""
    from apps.branches.models import Branch
    from apps.students.models import ATTENDING_STATUSES, Student

    branch_ids = list(Branch.objects.filter(organization=org).values_list("id", flat=True))
    branches = len(branch_ids)
    students = Student.objects.filter(
        branch_id__in=branch_ids, status__in=ATTENDING_STATUSES
    ).count()

    return {
        "branches": {"used": branches, "limit": org.max_branches},
        "students": {"used": students, "limit": org.max_students},
        "max_file_mb": org.max_file_mb,
        "plan": org.plan,
    }


def check_branch_limit(org: Organization):
    """Yangi filial qo'shishdan oldin limitni tekshiradi."""
    if not org:
        return
    from apps.branches.models import Branch

    current = Branch.objects.filter(organization=org).count()
    if current >= org.max_branches:
        raise ValidationError(
            f"Filial limiti ({org.max_branches}) to'ldi. Tarifni yangilang."
        )


def check_student_limit(org: Organization):
    """Yangi bola qo'shishdan oldin limitni tekshiradi."""
    if not org:
        return
    from apps.branches.models import Branch
    from apps.students.models import ATTENDING_STATUSES, Student

    branch_ids = Branch.objects.filter(organization=org).values_list("id", flat=True)
    current = Student.objects.filter(
        branch_id__in=branch_ids, status__in=ATTENDING_STATUSES
    ).count()
    if current >= org.max_students:
        raise ValidationError(
            f"Bola limiti ({org.max_students}) to'ldi. Tarifni yangilang."
        )


def _unique_slug(name: str) -> str:
    base = slugify(name) or "org"
    slug = base
    i = 1
    while Organization.objects.filter(slug=slug).exists():
        i += 1
        slug = f"{base}-{i}"
    return slug


@transaction.atomic
def onboard_organization(
    *, name: str, owner_phone: str, owner_first_name: str, owner_last_name: str,
    owner_password: str, first_branch_name: str, first_branch_address: str = "",
    plan: str = "STARTER", contact_email: str = "",
) -> dict:
    """
    §2.2 Yangi tashkilot onboarding — bir amalda tashkilot + egasi + birinchi filial.
    Dublikat telefon tekshiriladi.
    """
    from apps.branches.models import Branch
    from apps.users.models import User, UserRole

    if User.objects.filter(phone=owner_phone).exists():
        raise ValidationError(f"Bu telefon ({owner_phone}) allaqachon ro'yxatdan o'tgan.")

    org = Organization.objects.create(
        name=name,
        slug=_unique_slug(name),
        plan=plan,
        owner_phone=owner_phone,
        contact_email=contact_email,
    )

    branch = Branch.objects.create(
        organization=org,
        name=first_branch_name,
        address=first_branch_address or first_branch_name,
    )

    owner = User.objects.create(
        phone=owner_phone,
        first_name=owner_first_name,
        last_name=owner_last_name,
        role=UserRole.OWNER,
        organization=org,
        branch=branch,
        is_staff=False,
        is_superuser=False,
    )
    owner.set_password(owner_password)
    owner.save()

    return {
        "organization_id": org.id,
        "organization_name": org.name,
        "slug": org.slug,
        "owner_id": owner.id,
        "branch_id": branch.id,
    }
