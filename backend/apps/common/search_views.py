"""
§4.6 Global qidiruv — bola, ota-ona, telefon, guruh, xodim, filial.

Rol va filial scope saqlanadi: foydalanuvchi faqat ruxsat doirasidagi
ma'lumotni topadi (§3.1 majburiy qoida).
"""

from django.db.models import Q
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.users.models import UserRole

LIMIT_PER_GROUP = 5
MIN_QUERY_LEN = 2


class GlobalSearchView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        q = (request.query_params.get("q") or "").strip()
        if len(q) < MIN_QUERY_LEN:
            return Response({"query": q, "groups": []})

        user = request.user
        groups = []

        groups += self._children(user, q)
        groups += self._parents(user, q)
        groups += self._groups(user, q)
        groups += self._employees(user, q)
        groups += self._branches(user, q)

        total = sum(len(g["items"]) for g in groups)
        return Response({"query": q, "total": total, "groups": [g for g in groups if g["items"]]})

    # ── Scope yordamchisi ──
    @staticmethod
    def _scope_branch(qs, user, field="branch"):
        if user.has_full_access:
            return qs
        if user.role == UserRole.BRANCH_ADMIN and user.branch_id:
            return qs.filter(**{f"{field}_id": user.branch_id})
        return qs

    # ── Bolalar ──
    def _children(self, user, q):
        from apps.students.models import Student

        if user.role == UserRole.PARENT:
            qs = Student.objects.filter(parent__user=user)
        elif user.is_teacher:
            qs = Student.objects.filter(group__teacher=user)
        else:
            qs = self._scope_branch(Student.objects.all(), user)

        qs = qs.filter(
            Q(first_name__icontains=q) | Q(last_name__icontains=q)
            | Q(phone__icontains=q) | Q(parent__full_name__icontains=q)
            | Q(parent__phone__icontains=q)
        ).select_related("group", "branch")[:LIMIT_PER_GROUP]

        return [{
            "type": "child",
            "label": "Bolalar",
            "items": [
                {
                    "id": s.id,
                    "title": s.full_name,
                    "subtitle": " · ".join(filter(None, [s.group.name if s.group else None, s.branch.name if s.branch else None])),
                    "url": f"/students/{s.id}",
                }
                for s in qs
            ],
        }]

    # ── Ota-onalar ──
    def _parents(self, user, q):
        from apps.parents.models import Parent

        if user.role in (UserRole.PARENT, UserRole.TEACHER, UserRole.ASSISTANT_TEACHER):
            return []

        qs = Parent.objects.filter(
            Q(full_name__icontains=q) | Q(phone__icontains=q) | Q(secondary_phone__icontains=q)
        ).prefetch_related("children")[:LIMIT_PER_GROUP]

        return [{
            "type": "parent",
            "label": "Ota-onalar",
            "items": [
                {
                    "id": p.id,
                    "title": p.full_name,
                    "subtitle": f"{p.phone} · {p.children.count()} farzand",
                    "url": f"/parents/{p.id}",
                }
                for p in qs
            ],
        }]

    # ── Guruhlar ──
    def _groups(self, user, q):
        from apps.groups.models import Group

        if user.role == UserRole.PARENT:
            return []
        qs = Group.objects.all()
        if user.is_teacher:
            qs = qs.filter(teacher=user)
        else:
            qs = self._scope_branch(qs, user)

        qs = qs.filter(
            Q(name__icontains=q) | Q(teacher__first_name__icontains=q) | Q(teacher__last_name__icontains=q)
        ).select_related("branch", "teacher")[:LIMIT_PER_GROUP]

        return [{
            "type": "group",
            "label": "Guruhlar",
            "items": [
                {
                    "id": g.id,
                    "title": g.name,
                    "subtitle": " · ".join(filter(None, [
                        g.teacher.full_name if g.teacher else None,
                        g.branch.name if g.branch else None,
                    ])),
                    "url": f"/groups/{g.id}",
                }
                for g in qs
            ],
        }]

    # ── Xodimlar ──
    def _employees(self, user, q):
        from apps.employees.models import Employee

        if user.role in (UserRole.PARENT, UserRole.TEACHER, UserRole.ASSISTANT_TEACHER):
            return []

        qs = self._scope_branch(Employee.objects.all(), user).filter(
            Q(user__first_name__icontains=q) | Q(user__last_name__icontains=q)
            | Q(user__phone__icontains=q) | Q(position__icontains=q)
        ).select_related("user", "branch")[:LIMIT_PER_GROUP]

        return [{
            "type": "employee",
            "label": "Xodimlar",
            "items": [
                {
                    "id": e.id,
                    "title": e.user.full_name,
                    "subtitle": " · ".join(filter(None, [e.position or None, e.branch.name if e.branch else None])),
                    "url": "/employees",
                }
                for e in qs
            ],
        }]

    # ── Filiallar ──
    def _branches(self, user, q):
        from apps.branches.models import Branch

        if not user.has_full_access:
            return []

        qs = Branch.objects.filter(
            Q(name__icontains=q) | Q(address__icontains=q) | Q(phone__icontains=q)
        )[:LIMIT_PER_GROUP]

        return [{
            "type": "branch",
            "label": "Filiallar",
            "items": [
                {"id": b.id, "title": b.name, "subtitle": b.address, "url": "/branches"}
                for b in qs
            ],
        }]
