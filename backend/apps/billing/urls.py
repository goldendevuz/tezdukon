from rest_framework.routers import DefaultRouter

from apps.billing.views import (
    ExtraServiceViewSet,
    InvoiceViewSet,
    StudentServiceViewSet,
    StudentTariffViewSet,
    TariffViewSet,
)

router = DefaultRouter()
router.register("tariffs", TariffViewSet, basename="tariff")
router.register("services", ExtraServiceViewSet, basename="extra-service")
router.register("student-tariffs", StudentTariffViewSet, basename="student-tariff")
router.register("student-services", StudentServiceViewSet, basename="student-service")
router.register("invoices", InvoiceViewSet, basename="invoice")

urlpatterns = router.urls
