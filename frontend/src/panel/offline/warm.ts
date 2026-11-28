/**
 * Oflaynga tayyorgarlik: xodim sahifani ochmagan bo'lsa ham, kundalik ish ma'lumotlari
 * oldindan yuklab qo'yiladi. Kalit va manzillar sahifalardagi so'rovlar bilan bir xil.
 */

import type { QueryClient } from "@tanstack/react-query";
import type { Order, Page, User } from "../../shared/types";
import { api } from "../session";
import { catalogQuery } from "./catalog";

const FRESH = 4 * 60_000;

export async function warm(qc: QueryClient) {
  if (!navigator.onLine) return;
  const load = <T>(queryKey: unknown[], path: string) =>
    qc.prefetchQuery({ queryKey, queryFn: () => api.get<T>(path), staleTime: FRESH });

  try {
    const me = await qc.fetchQuery({
      queryKey: ["me"],
      queryFn: () => api.get<{ user: User }>("/api/auth/me"),
      staleTime: FRESH,
    });
    const courierOnly =
      me.user.roles.includes("courier") && !me.user.roles.some((r) => ["owner", "admin", "operator", "cashier"].includes(r));
    const common = [
      load(["attendance", "today"], "/api/attendance/today"),
      load(["users"], "/api/users"),
      load(["orders", "all", ""], "/api/orders?limit=100"),
      load(["orders", "mine", "active"], "/api/orders?mine=true&status=confirmed&status=delivering&limit=100"),
      load(["orders", "mine", "delivered"], "/api/orders?mine=true&status=delivered&limit=100"),
    ];
    const office = courierOnly
      ? []
      : [
          load(["dashboard"], "/api/dashboard"),
          load(["orders", "new"], "/api/orders?status=new&limit=8"),
          load(["tasks"], "/api/tasks"),
          load(["categories"], "/api/categories"),
          load(["stock"], "/api/stock"),
          load(["stock-progress"], "/api/stock/progress"),
          qc.prefetchQuery({ ...catalogQuery, staleTime: FRESH }),
        ];
    await Promise.all([...common, ...office]);
    // Ochiq buyurtmalarning tafsiloti ham oflaynda ochilsin
    for (const queryKey of [["orders", "all", ""], ["orders", "mine", "active"]]) {
      for (const order of qc.getQueryData<Page<Order>>(queryKey)?.items ?? []) {
        if (order.status !== "delivered" && order.status !== "cancelled") {
          const updatedAt = qc.getQueryState(queryKey)?.dataUpdatedAt ?? 0;
          if ((qc.getQueryState(["order", order.id])?.dataUpdatedAt ?? 0) < updatedAt) {
            qc.setQueryData(["order", order.id], order, { updatedAt });
          }
        }
      }
    }
  } catch {
    /* tarmoq uzildi — saqlangan ma'lumot bilan davom etamiz */
  }
}
