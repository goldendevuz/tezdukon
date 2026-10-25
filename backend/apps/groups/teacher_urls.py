"""Teacher dashboard URL'lari."""

from django.urls import path
from apps.groups.teacher_views import (
    TeacherDashboardView,
    TeacherGroupsView,
    TeacherGroupStudentsView,
)

urlpatterns = [
    path("dashboard/", TeacherDashboardView.as_view(), name="teacher-dashboard"),
    path("groups/", TeacherGroupsView.as_view(), name="teacher-groups"),
    path("groups/<int:group_id>/students/", TeacherGroupStudentsView.as_view(), name="teacher-group-students"),
]
