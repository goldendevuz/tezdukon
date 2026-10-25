"""
§18.1 Ovqatlanish API.

Yozish: egasi, super admin, filial admini, oshxona xodimi.
O'qish: barcha xodimlar; ota-ona faqat o'z filialining E'LON QILINGAN menyusi.
"""

from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import filters, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.meals.models import DailyMenu, Dish, MenuItem, MenuStatus
from apps.meals.serializers import DailyMenuSerializer, DishSerializer, MenuItemSerializer
from apps.meals.services import get_menu_allergy_warnings, publish_menu
from apps.users.models import UserRole

#: Menyuni tahrirlay oladigan rollar
MENU_STAFF_ROLES = (
    UserRole.OWNER,
    UserRole.SUPER_ADMIN,
    UserRole.BRANCH_ADMIN,
    UserRole.COOK,
)


class MenuWriteGuardMixin:
    permission_classes = [IsAuthenticated]

    def _assert_menu_staff(self):
        if self.request.user.role not in MENU_STAFF_ROLES:
            raise PermissionDenied("Menyuni faqat oshxona yoki administrator tahrirlaydi.")

    def create(self, request, *args, **kwargs):
        self._assert_menu_staff()
        return super().create(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        self._assert_menu_staff()
        return super().update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        self._assert_menu_staff()
        return super().destroy(request, *args, **kwargs)


class DishViewSet(MenuWriteGuardMixin, viewsets.ModelViewSet):
    queryset = Dish.objects.all()
    serializer_class = DishSerializer
    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ["is_active"]
    search_fields = ["name", "ingredients", "allergens"]


class DailyMenuViewSet(MenuWriteGuardMixin, viewsets.ModelViewSet):
    queryset = DailyMenu.objects.select_related("branch").prefetch_related("items__dish")
    serializer_class = DailyMenuSerializer
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["branch", "menu_date", "status"]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user

        if user.role == UserRole.PARENT:
            # Ota-ona: faqat farzandi o'qiydigan filial(lar)ning e'lon qilingan menyusi
            branch_ids = (
                user.parent_profile.children.values_list("branch_id", flat=True)
                if hasattr(user, "parent_profile")
                else []
            )
            return qs.filter(branch_id__in=list(branch_ids), status=MenuStatus.PUBLISHED)

        if user.has_full_access:
            return qs
        if user.branch_id:
            return qs.filter(branch_id=user.branch_id)
        return qs

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

    def destroy(self, request, *args, **kwargs):
        self._assert_menu_staff()
        menu = self.get_object()
        if menu.status == MenuStatus.PUBLISHED:
            raise PermissionDenied("E'lon qilingan menyuni o'chirib bo'lmaydi.")
        return super().destroy(request, *args, **kwargs)

    @action(detail=True, methods=["post"])
    def publish(self, request, pk=None):
        self._assert_menu_staff()
        menu = publish_menu(self.get_object(), request.user)
        return Response(DailyMenuSerializer(menu).data)

    @action(detail=True, methods=["get"], url_path="allergy-warnings")
    def allergy_warnings(self, request, pk=None):
        """Menyuni e'lon qilishdan oldin ko'riladigan ogohlantirishlar."""
        if request.user.role == UserRole.PARENT:
            raise PermissionDenied("Ruxsat yo'q.")
        warnings = get_menu_allergy_warnings(self.get_object())
        return Response({"count": len(warnings), "warnings": warnings})


class MenuItemViewSet(MenuWriteGuardMixin, viewsets.ModelViewSet):
    queryset = MenuItem.objects.select_related("dish", "menu")
    serializer_class = MenuItemSerializer
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["menu", "meal_type"]

    def _assert_menu_editable(self, menu):
        if menu.status == MenuStatus.PUBLISHED:
            raise PermissionDenied(
                "E'lon qilingan menyu tarkibini o'zgartirib bo'lmaydi."
            )

    def perform_create(self, serializer):
        self._assert_menu_editable(serializer.validated_data["menu"])
        serializer.save()

    def perform_update(self, serializer):
        self._assert_menu_editable(serializer.instance.menu)
        serializer.save()

    def perform_destroy(self, instance):
        self._assert_menu_editable(instance.menu)
        instance.delete()
