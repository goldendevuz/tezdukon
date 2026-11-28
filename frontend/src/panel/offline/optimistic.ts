/** Navbatga qo'yilgan amalning natijasini ekranda darhol ko'rsatish (server javobini kutmasdan). */

import type { QueryClient } from "@tanstack/react-query";
import type { AttendanceToday, Order, Page, StockRow, Tenant } from "../../shared/types";
import type { Entry } from "./outbox";

function patchOrder(qc: QueryClient, id: string, patch: Partial<Order>) {
  qc.setQueryData<Order>(["order", id], (o) => o && { ...o, ...patch });
  qc.setQueriesData<Page<Order>>({ queryKey: ["orders"] }, (page) =>
    page && { ...page, items: page.items.map((o) => (o.id === id ? { ...o, ...patch } : o)) },
  );
  if (patch.status !== "delivered") return;
  // Kuryer ro'yxati: yetkazilgan buyurtma «faol»dan «yetkazilgan»ga o'tadi
  const active = qc.getQueryData<Page<Order>>(["orders", "mine", "active"]);
  const moved = active?.items.find((o) => o.id === id);
  if (!active || !moved) return;
  qc.setQueryData<Page<Order>>(["orders", "mine", "active"], {
    items: active.items.filter((o) => o.id !== id),
    total: active.total - 1,
  });
  qc.setQueryData<Page<Order>>(["orders", "mine", "delivered"], (done) =>
    done && { items: [{ ...moved, ...patch }, ...done.items], total: done.total + 1 },
  );
}

function patchStock(qc: QueryClient, changes: Map<string, (qty: number) => number>) {
  qc.setQueryData<StockRow[]>(["stock"], (rows) =>
    rows?.map((r) => {
      const change = changes.get(r.product_id);
      return change ? { ...r, qty: String(change(Number(r.qty))), counted: true } : r;
    }),
  );
}

export function applyOptimistic(qc: QueryClient, { op, occurredAt }: Entry) {
  switch (op.kind) {
    case "order.status":
      patchOrder(qc, op.orderId, {
        status: op.status,
        ...(op.status === "confirmed" ? { confirmed_at: occurredAt } : {}),
        ...(op.status === "delivered" ? { delivered_at: occurredAt } : {}),
      });
      break;
    case "order.paid":
      patchOrder(qc, op.orderId, { payment_status: "paid" });
      break;
    case "attendance": {
      const timeZone = qc.getQueryData<{ tenant: Tenant }>(["me"])?.tenant.timezone;
      const date = new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date(occurredAt));
      qc.setQueryData<AttendanceToday>(["attendance", "today"], (saved) => {
        const day = saved?.work_date === date ? saved : { work_date: date, check_in: null, check_out: null };
        return { ...day, [op.action === "check-in" ? "check_in" : "check_out"]: occurredAt };
      });
      break;
    }
    case "stock.bulk":
      patchStock(
        qc,
        new Map(
          op.body.items.map((i) => [
            i.product_id,
            (qty: number) => (op.body.mode === "count" ? Number(i.qty) : qty + Number(i.qty)),
          ]),
        ),
      );
      break;
    case "stock.movement": {
      const amount = Number(op.body.qty);
      patchStock(
        qc,
        new Map([
          [
            op.body.product_id,
            (qty: number) => (op.body.kind === "adjustment" ? amount : op.body.kind === "receipt" ? qty + amount : qty - amount),
          ],
        ]),
      );
      break;
    }
    case "order.create":
      break; // raqamni server beradi — navbat ro'yxatida ko'rinadi
  }
}
