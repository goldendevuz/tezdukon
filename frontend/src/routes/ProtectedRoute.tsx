/**
 * ProtectedRoute — auth tekshiruvi.
 * RoleBasedRoute — role bo'yicha tekshiruv.
 */

import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuthStore } from "@/store/authStore";

export function ProtectedRoute() {
  const { isAuthenticated } = useAuthStore();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <Outlet />;
}

interface RoleBasedRouteProps {
  allowedRoles: string[];
  children?: React.ReactNode;
}

export function RoleBasedRoute({ allowedRoles, children }: RoleBasedRouteProps) {
  const { user } = useAuthStore();

  if (!user || !allowedRoles.includes(user.role)) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-red-600">Ruxsat yo'q</h1>
          <p className="text-gray-500 mt-2">Bu sahifaga kirishga ruxsatingiz yo'q.</p>
        </div>
      </div>
    );
  }

  return <>{children || <Outlet />}</>;
}
