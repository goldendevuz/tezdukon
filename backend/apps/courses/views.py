from rest_framework import filters, viewsets
from apps.courses.models import Course
from apps.courses.serializers import CourseSerializer
from apps.common.permissions import IsAdmin


class CourseViewSet(viewsets.ModelViewSet):
    queryset = Course.objects.order_by("name")
    serializer_class = CourseSerializer
    permission_classes = [IsAdmin]
    filter_backends = [filters.SearchFilter]
    search_fields = ["name"]

    def get_queryset(self):
        # §2.2 Kurs katalogi tashkilot doirasida
        from apps.common.tenancy import scope_to_tenant

        return scope_to_tenant(
            super().get_queryset(), self.request.user, org_path="organization",
        )

    def perform_create(self, serializer):
        serializer.save(organization_id=getattr(self.request.user, "organization_id", None))
