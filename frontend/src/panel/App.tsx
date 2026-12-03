import { useQuery } from "@tanstack/react-query";
import { createContext, useContext, useSyncExternalStore } from "react";
import { Navigate, Route, Routes } from "react-router";
import type { Tenant, User } from "../shared/types";
import { Spinner } from "../shared/ui";
import { Shell } from "./Shell";
import { Attendance } from "./pages/Attendance";
import { BookingSetup } from "./pages/BookingSetup";
import { Bookings } from "./pages/Bookings";
import { Billing } from "./pages/Billing";
import { PlatformAdmin } from "./pages/PlatformAdmin";
import { Dashboard } from "./pages/Dashboard";
import { Deliveries } from "./pages/Deliveries";
import { Login } from "./pages/Login";
import { NewOrder } from "./pages/NewOrder";
import { OrderDetail } from "./pages/OrderDetail";
import { Orders } from "./pages/Orders";
import { Payroll } from "./pages/Payroll";
import { Products } from "./pages/Products";
import { Register } from "./pages/Register";
import { Reports } from "./pages/Reports";
import { Settings } from "./pages/Settings";
import { Staff } from "./pages/Staff";
import { Stock } from "./pages/Stock";
import { StockEntry } from "./pages/StockEntry";
import { Tasks } from "./pages/Tasks";
import { api, isLoggedIn, subscribe } from "./session";

interface Me {
  user: User;
  tenant: Tenant;
}

const MeContext = createContext<Me | null>(null);

/** Faqat kuryer: boshqaruv rollari yo'q (backend `courier_only` bilan mos). */
export function isCourierOnly(user: User): boolean {
  const managers = ["owner", "admin", "operator", "cashier"] as const;
  return user.roles.includes("courier") && !managers.some((r) => user.roles.includes(r));
}

/** Kunlik hisobot va xarajatlar: ega, administrator, kassir (backend `finance` bilan mos). */
export function canSeeReports(user: User): boolean {
  return (["owner", "admin", "cashier"] as const).some((r) => user.roles.includes(r));
}

/** Obuna va to'lov: faqat ega va administrator (backend `billing.admin` bilan mos). */
export function isAdmin(user: User): boolean {
  return user.roles.includes("owner") || user.roles.includes("admin");
}

export function useMe(): Me {
  const me = useContext(MeContext);
  if (!me) throw new Error("useMe outside of authenticated area");
  return me;
}

export function App() {
  const loggedIn = useSyncExternalStore(subscribe, isLoggedIn);
  if (!loggedIn) {
    return (
      <Routes>
        <Route path="register" element={<Register />} />
        <Route path="*" element={<Login />} />
      </Routes>
    );
  }
  return <Authenticated />;
}

function Authenticated() {
  const me = useQuery({ queryKey: ["me"], queryFn: () => api.get<Me>("/api/auth/me") });
  if (!me.data) return <Spinner className="min-h-dvh items-center" />;

  return (
    <MeContext.Provider value={me.data}>
      <Routes>
        <Route element={<Shell />}>
          <Route
            index
            element={
              me.data.tenant.business_type === "barbershop" ? (
                <Navigate to="/bookings" replace />
              ) : isCourierOnly(me.data.user) ? (
                <Navigate to="/deliveries" replace />
              ) : (
                <Dashboard />
              )
            }
          />
          <Route path="deliveries" element={<Deliveries />} />
          <Route path="orders" element={<Orders />} />
          <Route path="orders/new" element={<NewOrder />} />
          <Route path="orders/:id" element={<OrderDetail />} />
          <Route path="products" element={<Products />} />
          <Route path="stock" element={<Stock />} />
          <Route path="stock/entry" element={<StockEntry />} />
          <Route path="bookings" element={<Bookings />} />
          <Route path="booking-setup" element={isAdmin(me.data.user) ? <BookingSetup /> : <Navigate to="/" replace />} />
          <Route path="tasks" element={<Tasks />} />
          <Route path="attendance" element={<Attendance />} />
          <Route path="payroll" element={<Payroll />} />
          <Route path="reports" element={canSeeReports(me.data.user) ? <Reports /> : <Navigate to="/" replace />} />
          <Route path="staff" element={<Staff />} />
          <Route path="settings" element={<Settings />} />
          <Route path="platform" element={<PlatformAdmin />} />
          <Route path="billing" element={isAdmin(me.data.user) ? <Billing /> : <Navigate to="/" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </MeContext.Provider>
  );
}
