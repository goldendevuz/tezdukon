from django.urls import path
from rest_framework.routers import DefaultRouter

from apps.documents.views import DocumentDownloadView, DocumentViewSet

router = DefaultRouter()
router.register("", DocumentViewSet, basename="document")

urlpatterns = [
    path("download/", DocumentDownloadView.as_view(), name="document-download"),
    *router.urls,
]
