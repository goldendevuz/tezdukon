from rest_framework.routers import DefaultRouter

from apps.meals.views import DailyMenuViewSet, DishViewSet, MenuItemViewSet

router = DefaultRouter()
router.register("dishes", DishViewSet, basename="dish")
router.register("menus", DailyMenuViewSet, basename="daily-menu")
router.register("menu-items", MenuItemViewSet, basename="menu-item")

urlpatterns = router.urls
