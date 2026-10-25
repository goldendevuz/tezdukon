"""
§2.2 Ko'p tenantlik yordamchilari.

Har domen obyekti filial orqali tashkilotga tegishli. `has_full_access`
(OWNER/SUPER_ADMIN) filial cheklovisiz so'rov qaytaradi — shu joylarda
tenant (tashkilot) cheklovi qo'llanishi shart, aks holda boshqa tashkilot
ma'lumoti sizadi.

Foydalanish (viewset.get_queryset ichida):
    qs = scope_to_tenant(qs, self.request.user, branch_path="branch")
    # Branch modelining o'zi uchun:
    qs = scope_to_tenant(qs, self.request.user, branch_path=None, org_path="organization")
"""


def get_user_org_id(user):
    """Foydalanuvchi tashkiloti (None = tenant biriktirilmagan / superuser)."""
    return getattr(user, "organization_id", None)


def org_branch_ids(user):
    """
    Foydalanuvchi tashkilotidagi filial id'lari ro'yxati.

    Agregat servislar (aging, funnel, AI tool'lar) filial bo'yicha jamlaganда
    tashkilot doirasidan chiqib ketmasligi uchun ishlatiladi.
    -> None: Django superuser (barcha tashkilotlar) yoki tenant yo'q.
    """
    if getattr(user, "is_superuser", False):
        return None
    org_id = get_user_org_id(user)
    if not org_id:
        return []
    from apps.branches.models import Branch

    return list(Branch.objects.filter(organization_id=org_id).values_list("id", flat=True))


def scope_to_tenant(qs, user, *, branch_path: str = "branch", org_path: str | None = None):
    """
    Querysetni foydalanuvchi tashkiloti bilan cheklaydi.

    - `org_path` berilsa: shu maydon orqali to'g'ridan-to'g'ri filtr (Branch, User).
    - aks holda `branch_path` orqali: `<branch_path>__organization_id`.
    - Django superuser (is_superuser) — barcha tashkilotlarni ko'radi (platforma admin).
    - Tashkiloti yo'q foydalanuvchi — bo'sh natija (xavfsiz standart).
    """
    if getattr(user, "is_superuser", False):
        return qs

    org_id = get_user_org_id(user)
    if not org_id:
        return qs.none()

    if org_path:
        return qs.filter(**{f"{org_path}_id": org_id})
    return qs.filter(**{f"{branch_path}__organization_id": org_id})


class TenantScopedMixin:
    """
    Viewset mixin — get_queryset natijasini tenant bilan cheklaydi.

    `tenant_branch_path` (standart "branch") yoki `tenant_org_path` sozlanadi.
    Mixin `super().get_queryset()` natijasiga qo'llaydi, shuning uchun mavjud
    rol/filial cheklovlari saqlanadi — tenant cheklovi ular ustiga qo'shiladi.
    """

    tenant_branch_path: str = "branch"
    tenant_org_path: str | None = None

    def get_queryset(self):
        qs = super().get_queryset()
        return scope_to_tenant(
            qs, self.request.user,
            branch_path=self.tenant_branch_path,
            org_path=self.tenant_org_path,
        )
