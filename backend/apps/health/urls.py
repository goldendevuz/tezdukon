from rest_framework.routers import DefaultRouter

from apps.health.views import HealthProfileViewSet, MedicationOrderViewSet, VaccinationViewSet

router = DefaultRouter()
router.register("profiles", HealthProfileViewSet, basename="health-profile")
router.register("vaccinations", VaccinationViewSet, basename="vaccination")
router.register("medications", MedicationOrderViewSet, basename="medication-order")

urlpatterns = router.urls
