"""
Role-based va object-level permission classlar.

Har bir class REST framework IsAuthenticated dan meros oladi.
Object-level permission: teacher → o'z guruhi, parent → o'z farzandi.
"""

from rest_framework.permissions import BasePermission, IsAuthenticated

from apps.users.models import UserRole


class RolePermission(IsAuthenticated):
    """Base class — allowed_roles ro'yxatini tekshiradi."""

    allowed_roles: tuple = ()

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        return request.user.role in self.allowed_roles


class IsOwner(RolePermission):
    allowed_roles = (UserRole.OWNER,)


class IsSuperAdmin(RolePermission):
    allowed_roles = (UserRole.SUPER_ADMIN,)


class IsOwnerOrSuperAdmin(RolePermission):
    allowed_roles = (UserRole.OWNER, UserRole.SUPER_ADMIN)


class IsBranchAdmin(RolePermission):
    allowed_roles = (UserRole.OWNER, UserRole.SUPER_ADMIN, UserRole.BRANCH_ADMIN)


class IsAdmin(RolePermission):
    allowed_roles = (
        UserRole.OWNER,
        UserRole.SUPER_ADMIN,
        UserRole.BRANCH_ADMIN,
        UserRole.ADMIN,
    )


class IsAccountant(RolePermission):
    allowed_roles = (
        UserRole.OWNER,
        UserRole.SUPER_ADMIN,
        UserRole.BRANCH_ADMIN,
        UserRole.ACCOUNTANT,
    )


class IsTeacher(RolePermission):
    allowed_roles = (
        UserRole.OWNER,
        UserRole.SUPER_ADMIN,
        UserRole.TEACHER,
        UserRole.ASSISTANT_TEACHER,
    )


class IsReceptionist(RolePermission):
    allowed_roles = (
        UserRole.OWNER,
        UserRole.SUPER_ADMIN,
        UserRole.BRANCH_ADMIN,
        UserRole.ADMIN,
        UserRole.RECEPTIONIST,
    )


class IsHRManager(RolePermission):
    allowed_roles = (UserRole.OWNER, UserRole.SUPER_ADMIN, UserRole.HR_MANAGER)


class IsParent(RolePermission):
    allowed_roles = (UserRole.PARENT,)


class IsStudent(RolePermission):
    allowed_roles = (UserRole.STUDENT,)


class IsAuditor(RolePermission):
    allowed_roles = (UserRole.OWNER, UserRole.SUPER_ADMIN, UserRole.AUDITOR)


class IsEmployee(IsAuthenticated):
    """Barcha xodimlar: teacher, admin, accountant, va h.k."""

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        return request.user.role not in (UserRole.PARENT, UserRole.STUDENT)


class CanViewStudent(IsAuthenticated):
    """Teacher faqat o'z grupidagi o'quvchilarni ko'radi."""

    def has_object_permission(self, request, view, obj):
        user = request.user
        if user.has_full_access:
            return True
        if user.role in (UserRole.BRANCH_ADMIN, UserRole.NURSE):
            return obj.branch == user.branch
        if user.role in (UserRole.TEACHER, UserRole.ASSISTANT_TEACHER):
            return obj.group and obj.group.teacher == user
        if user.role == UserRole.PARENT:
            return obj.parent and obj.parent.user == user
        return False


class CanManagePayment(IsAuthenticated):
    """Payment yaratish/tahrirlash ruxsati."""

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        return request.user.role in (
            UserRole.OWNER,
            UserRole.SUPER_ADMIN,
            UserRole.BRANCH_ADMIN,
            UserRole.ACCOUNTANT,
        )


class CanCancelPayment(IsAuthenticated):
    """Payment bekor qilish — faqat yuqori rollar."""

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        return request.user.role in (
            UserRole.OWNER,
            UserRole.SUPER_ADMIN,
            UserRole.ACCOUNTANT,
        )


class CanManageExpense(IsAuthenticated):
    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        return request.user.role in (
            UserRole.OWNER,
            UserRole.SUPER_ADMIN,
            UserRole.BRANCH_ADMIN,
            UserRole.ACCOUNTANT,
        )


class CanMarkAttendance(IsAuthenticated):
    """Teacher va unga ruxsat berilgan yordamchi."""

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        return request.user.role in (
            UserRole.OWNER,
            UserRole.SUPER_ADMIN,
            UserRole.BRANCH_ADMIN,
            UserRole.ADMIN,
            UserRole.TEACHER,
            UserRole.ASSISTANT_TEACHER,
        )

    def has_object_permission(self, request, view, obj):
        user = request.user
        if user.has_full_access or user.is_branch_admin:
            return True
        # Teacher faqat o'z guruhiga
        return obj.teacher == user


class CanViewPayroll(IsAuthenticated):
    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        return request.user.role in (
            UserRole.OWNER,
            UserRole.SUPER_ADMIN,
            UserRole.HR_MANAGER,
            UserRole.BRANCH_ADMIN,
            UserRole.ACCOUNTANT,
        )


class CanApproveSalary(IsAuthenticated):
    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        return request.user.role in (UserRole.OWNER, UserRole.SUPER_ADMIN)


class CanViewKPI(IsAuthenticated):
    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        return request.user.role in (
            UserRole.OWNER,
            UserRole.SUPER_ADMIN,
            UserRole.BRANCH_ADMIN,
            UserRole.HR_MANAGER,
        )


class CanManageNotifications(IsAuthenticated):
    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        return request.user.role in (
            UserRole.OWNER,
            UserRole.SUPER_ADMIN,
            UserRole.BRANCH_ADMIN,
        )


class IsBranchScoped(IsAuthenticated):
    """
    Branch admin faqat o'z filialining obyektini ko'radi.
    obj.branch == user.branch tekshiruvi.
    """

    def has_object_permission(self, request, view, obj):
        user = request.user
        if user.has_full_access:
            return True
        if user.role == UserRole.BRANCH_ADMIN:
            branch = getattr(obj, "branch", None) or getattr(obj, "branch_id", None)
            return branch == user.branch or branch == user.branch_id
        return True


# ─────────────────────────────────────────────────────────────
# §18 Tibbiy ma'lumot maxfiyligi
# ─────────────────────────────────────────────────────────────

#: Tibbiy ma'lumotni ko'ra oladigan xodim rollari.
#: Tarbiyachi ataylab kiritilmagan (§18 "Maxfiylik" bandi).
MEDICAL_STAFF_ROLES = (
    UserRole.OWNER,
    UserRole.SUPER_ADMIN,
    UserRole.BRANCH_ADMIN,
    UserRole.NURSE,
)


class CanAccessMedicalData(IsAuthenticated):
    """
    Tibbiy ma'lumotga kirish: maxsus ruxsatli xodim yoki bolaning o'z ota-onasi.

    Ota-ona uchun yozish taqiqlanadi — u faqat o'qiydi va rozilik beradi
    (rozilik alohida action orqali).
    """

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        return request.user.role in MEDICAL_STAFF_ROLES or request.user.role == UserRole.PARENT

    def has_object_permission(self, request, view, obj):
        user = request.user
        if user.role in MEDICAL_STAFF_ROLES:
            return True

        if user.role == UserRole.PARENT:
            if request.method not in ("GET", "HEAD", "OPTIONS"):
                return False
            student = getattr(obj, "student", None)
            return bool(student and student.parent_id and student.parent.user_id == user.id)

        return False
