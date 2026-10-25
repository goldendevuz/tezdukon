"""Bogcha CRM URL Configuration."""

from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from rest_framework_simplejwt.views import TokenRefreshView

from apps.common.search_views import GlobalSearchView
from apps.users.views import CustomTokenObtainPairView, LogoutView, MeView

urlpatterns = [
    # Admin
    path(settings.DJANGO_ADMIN_URL, admin.site.urls),

    # Health check
    path("api/health/", include("apps.common.urls")),

    # §4.6 Global qidiruv
    path("api/search/", GlobalSearchView.as_view(), name="global_search"),

    # Authentication
    path("api/auth/login/", CustomTokenObtainPairView.as_view(), name="token_obtain_pair"),
    path("api/auth/refresh/", TokenRefreshView.as_view(), name="token_refresh"),
    path("api/auth/me/", MeView.as_view(), name="auth_me"),
    path("api/auth/logout/", LogoutView.as_view(), name="auth_logout"),

    # Owner
    path("api/owner/", include("apps.reports.owner_urls")),

    # Admin
    path("api/admin/", include("apps.reports.admin_urls")),

    # Teacher
    path("api/teacher/", include("apps.groups.teacher_urls")),

    # Parent
    path("api/parent/", include("apps.parents.urls")),

    # Courses
    path("api/courses/", include("apps.courses.urls")),

    # Branches
    path("api/branches/", include("apps.branches.urls")),

    # Groups
    path("api/groups/", include("apps.groups.urls")),

    # Students
    path("api/students/", include("apps.students.urls")),

    # Parents management (admin)
    path("api/parents/", include("apps.parents.admin_urls")),

    # Employees
    path("api/employees/", include("apps.employees.urls")),

    # Payments
    path("api/payments/", include("apps.payments.urls")),

    # Expenses
    path("api/expenses/", include("apps.expenses.urls")),

    # Attendance
    path("api/attendance/", include("apps.attendance.urls")),

    # §7.4 Kunlik jurnal
    path("api/daily-reports/", include("apps.daily_reports.urls")),
    path("api/medical/", include("apps.health.urls")),
    path("api/meals/", include("apps.meals.urls")),
    path("api/billing/", include("apps.billing.urls")),
    path("api/gateway/", include("apps.gateway.urls")),
    path("api/documents/", include("apps.documents.urls")),
    path("api/ai/", include("apps.ai_assistant.urls")),
    path("api/organizations/", include("apps.organizations.urls")),

    # Schedules
    path("api/schedules/", include("apps.schedules.urls")),
    path("api/scheduling/", include("apps.scheduling.urls")),
    path("api/integrations/", include("apps.integrations.urls")),

    # Leads
    path("api/leads/", include("apps.leads.urls")),

    # Payroll
    path("api/payroll/", include("apps.payroll.urls")),

    # KPI
    path("api/kpi/", include("apps.kpi.urls")),

    # Notifications
    path("api/notifications/", include("apps.notifications.urls")),

    # Telegram
    path("api/telegram/", include("apps.telegram_bot.urls")),

    # Reports
    path("api/reports/", include("apps.reports.urls")),

    # API docs (only in debug)
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
    urlpatterns += static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)
