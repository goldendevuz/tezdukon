from rest_framework.routers import DefaultRouter

from apps.scheduling.views import GroupScheduleViewSet, RoomViewSet

router = DefaultRouter()
router.register("rooms", RoomViewSet, basename="room")
router.register("group-schedules", GroupScheduleViewSet, basename="group-schedule")

# Sehrgar action'lari RoomViewSet'da: /api/scheduling/rooms/check|available|suggest/
urlpatterns = router.urls
