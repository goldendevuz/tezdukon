import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ProtectedRoute, RoleBasedRoute } from "./ProtectedRoute";
import { useAuthStore } from "@/store/authStore";
import { lazy, Suspense } from "react";
import { AppLayout } from "@/components/layout/AppLayout";

const LoginPage = lazy(() => import("@/features/auth/LoginPage"));
const OwnerDashboard = lazy(() => import("@/features/owner/OwnerDashboard"));
const AdminDashboard = lazy(() => import("@/features/admin/AdminDashboard"));
const TeacherDashboard = lazy(() => import("@/features/teacher/TeacherDashboard"));
const AttendanceMarking = lazy(() => import("@/features/attendance/AttendanceMarking"));
const AttendancePage = lazy(() => import("@/features/attendance/AttendancePage"));
const ParentDashboard = lazy(() => import("@/features/parent/ParentDashboard"));
const PaymentsPage = lazy(() => import("@/features/payments/PaymentsPage"));
const StudentsPage = lazy(() => import("@/features/students/StudentsPage"));
const NotificationsPage = lazy(() => import("@/features/notifications/NotificationsPage"));
const TelegramLinkPage = lazy(() => import("@/features/telegram/TelegramLinkPage"));
const BranchesPage = lazy(() => import("@/features/branches/BranchesPage"));
const EmployeesPage = lazy(() => import("@/features/employees/EmployeesPage"));
const GroupsPage = lazy(() => import("@/features/groups/GroupsPage"));
const LeadsPage = lazy(() => import("@/features/leads/LeadsPage"));
const ExpensesPage = lazy(() => import("@/features/expenses/ExpensesPage"));
const PayrollPage = lazy(() => import("@/features/payroll/PayrollPage"));
const StaffAttendancePage = lazy(() => import("@/features/payroll/StaffAttendancePage"));
const CoursesPage = lazy(() => import("@/features/courses/CoursesPage"));
const SchedulePage = lazy(() => import("@/features/schedules/SchedulePage"));
const TeacherGroupsPage = lazy(() => import("@/features/teacher/TeacherGroupsPage"));
const AttendanceHub = lazy(() => import("@/features/attendance/AttendanceHub"));
const GroupDetailPage = lazy(() => import("@/features/groups/GroupDetailPage"));
const RoomsPage = lazy(() => import("@/features/scheduling/RoomsPage"));
const IntegrationsPage = lazy(() => import("@/features/integrations/IntegrationsPage"));
const ChildProfilePage = lazy(() => import("@/features/students/ChildProfilePage"));
const ParentProfilePage = lazy(() => import("@/features/parents/ParentProfilePage"));
const DailyJournalPage = lazy(() => import("@/features/dailyreports/DailyJournalPage"));
const MenuPage = lazy(() => import("@/features/meals/MenuPage"));
const DishesPage = lazy(() => import("@/features/meals/DishesPage"));
const TariffsPage = lazy(() => import("@/features/billing/TariffsPage"));
const DebtorsPage = lazy(() => import("@/features/billing/DebtorsPage"));
const ReportsPage = lazy(() => import("@/features/reports/ReportsPage"));
const AIAssistantPage = lazy(() => import("@/features/ai/AIAssistantPage"));
const OrganizationsPage = lazy(() => import("@/features/organizations/OrganizationsPage"));
const SettingsPage = lazy(() => import("@/features/settings/SettingsPage"));

const OWNER_ROLES = ["OWNER", "SUPER_ADMIN"];
const ADMIN_ROLES = ["OWNER", "SUPER_ADMIN", "BRANCH_ADMIN", "ADMIN", "ACCOUNTANT", "HR_MANAGER", "RECEPTIONIST"];
const TEACHER_ROLES = ["TEACHER", "ASSISTANT_TEACHER"];
const KITCHEN_ROLES = ["OWNER", "SUPER_ADMIN", "BRANCH_ADMIN", "COOK"];
const PARENT_ROLES = ["PARENT"];
const FINANCE_ROLES = ["OWNER", "SUPER_ADMIN", "BRANCH_ADMIN", "ACCOUNTANT"];
const HR_ROLES = ["OWNER", "SUPER_ADMIN", "BRANCH_ADMIN", "HR_MANAGER"];

function RootRedirect() {
  const { user } = useAuthStore();
  if (!user) return <Navigate to="/login" replace />;
  if (OWNER_ROLES.includes(user.role)) return <Navigate to="/owner" replace />;
  if (TEACHER_ROLES.includes(user.role)) return <Navigate to="/teacher" replace />;
  if (PARENT_ROLES.includes(user.role)) return <Navigate to="/parent" replace />;
  if (user.role === "COOK") return <Navigate to="/menu" replace />;
  if (user.role === "NURSE") return <Navigate to="/students" replace />;
  return <Navigate to="/admin" replace />;
}

function PageLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600" />
    </div>
  );
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          {/* Public */}
          <Route path="/login" element={<LoginPage />} />

          {/* Protected — with sidebar layout */}
          <Route element={<ProtectedRoute />}>
            <Route path="/" element={<RootRedirect />} />

            {/* Layout wrapper for staff */}
            <Route element={<RoleBasedRoute allowedRoles={[...OWNER_ROLES, ...ADMIN_ROLES, ...TEACHER_ROLES, "NURSE", "COOK"]} />}>
              <Route element={<AppLayout />}>

                {/* Owner */}
                <Route element={<RoleBasedRoute allowedRoles={OWNER_ROLES} />}>
                  <Route path="/owner" element={<OwnerDashboard />} />
                  <Route path="/branches" element={<BranchesPage />} />
                  <Route path="/organizations" element={<OrganizationsPage />} />
                </Route>

                {/* Admin + Owner */}
                {/* Bolalar — hamshira ham ko'radi (§18 tibbiy tab) */}
                <Route element={<RoleBasedRoute allowedRoles={[...ADMIN_ROLES, "NURSE"]} />}>
                  <Route path="/students" element={<StudentsPage />} />
                  <Route path="/students/:id" element={<ChildProfilePage />} />
                </Route>

                <Route element={<RoleBasedRoute allowedRoles={ADMIN_ROLES} />}>
                  <Route path="/admin" element={<AdminDashboard />} />
                  <Route path="/parents/:id" element={<ParentProfilePage />} />
                  <Route path="/courses" element={<CoursesPage />} />
                  <Route path="/groups" element={<GroupsPage />} />
                  <Route path="/groups/:id" element={<GroupDetailPage />} />
                  <Route path="/rooms" element={<RoomsPage />} />
                  <Route path="/integrations" element={<IntegrationsPage />} />
                  <Route path="/leads" element={<LeadsPage />} />
                  <Route path="/reports" element={<ReportsPage />} />
                  <Route path="/ai" element={<AIAssistantPage />} />
                  <Route path="/attendance" element={<AttendanceHub />} />
                  <Route path="/attendance/history" element={<AttendancePage />} />
                  <Route path="/payments" element={<PaymentsPage />} />
                </Route>

                {/* Finance */}
                <Route element={<RoleBasedRoute allowedRoles={FINANCE_ROLES} />}>
                  <Route path="/expenses" element={<ExpensesPage />} />
                  {/* §14.1 Tarif va qo'shimcha xizmatlar */}
                  <Route path="/tariffs" element={<TariffsPage />} />
                  {/* §14.4 Qarzdorlik */}
                  <Route path="/debtors" element={<DebtorsPage />} />
                </Route>

                {/* HR */}
                <Route element={<RoleBasedRoute allowedRoles={HR_ROLES} />}>
                  <Route path="/employees" element={<EmployeesPage />} />
                  <Route path="/payroll" element={<PayrollPage />} />
                  <Route path="/staff-attendance" element={<StaffAttendancePage />} />
                </Route>

                {/* Schedule */}
                <Route element={<RoleBasedRoute allowedRoles={ADMIN_ROLES} />}>
                  <Route path="/schedule" element={<SchedulePage />} />
                </Route>

                {/* Teacher */}
                <Route element={<RoleBasedRoute allowedRoles={TEACHER_ROLES} />}>
                  <Route path="/teacher" element={<TeacherDashboard />} />
                  <Route path="/teacher/groups" element={<TeacherGroupsPage />} />
                  <Route path="/teacher/attendance/monthly" element={<AttendanceHub />} />
                </Route>

                {/* Attendance marking — both teacher and admin */}
                <Route path="/teacher/attendance" element={<AttendanceMarking />} />

                {/* §7.4 Kunlik jurnal — tarbiyachi va admin */}
                <Route path="/journal" element={<DailyJournalPage />} />

                {/* §18.1 Ovqatlanish — menyu barcha xodimga ko'rinadi, tahrir oshxona/adminda */}
                <Route path="/menu" element={<MenuPage />} />
                <Route element={<RoleBasedRoute allowedRoles={KITCHEN_ROLES} />}>
                  <Route path="/menu/dishes" element={<DishesPage />} />
                </Route>

                {/* Shared */}
                <Route path="/notifications" element={<NotificationsPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/telegram/link" element={<TelegramLinkPage />} />
              </Route>
            </Route>

            {/* Parent — own layout (no sidebar) */}
            <Route element={<RoleBasedRoute allowedRoles={PARENT_ROLES} />}>
              <Route path="/parent" element={<ParentDashboard />} />
              {/* Ota-ona uchun Telegram ulash (xodim yo'li rolga yopiq) */}
              <Route path="/parent/telegram" element={<TelegramLinkPage />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}