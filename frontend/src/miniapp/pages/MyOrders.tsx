import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { dateTime, money } from "../../shared/format";
import type { Order } from "../../shared/types";
import { Badge, Spinner, statusTone } from "../../shared/ui";
import { shopApi } from "../App";
import { PayButton } from "../components/PayButton";
import { Screen } from "./Checkout";

export function MyOrders({ base, onBack }: { base: string; onBack: () => void }) {
  const { t } = useTranslation();
  const orders = useQuery({ queryKey: ["my-orders"], queryFn: () => shopApi.get<Order[]>(`${base}/orders`) });

  return (
    <Screen title={t("shop.myOrders")} onBack={onBack}>
      {orders.isLoading ? (
        <Spinner />
      ) : !orders.data?.length ? (
        <p className="py-16 text-center text-[var(--mx-hint)]">{t("shop.noOrders")}</p>
      ) : (
        <ul className="space-y-2.5">
          {orders.data.map((o) => (
            <li key={o.id} className="mx-card mx-rise bg-[var(--mx-bg)] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold">#{o.number}</span>
                <Badge tone={statusTone[o.status]}>{t(`status.${o.status}`)}</Badge>
              </div>
              <p className="mt-1 text-xs text-[var(--mx-hint)]">{dateTime(o.created_at)}</p>
              <p className="mt-2 line-clamp-2 text-sm">{o.items.map((i) => `${i.name} × ${Number(i.qty)}`).join(", ")}</p>
              <p className="tabular mt-2 font-extrabold">{money(o.total)}</p>
              {o.payment_method === "online" && o.payment_status === "paid" && (
                <p className="mt-1 text-sm font-bold text-emerald-600">{t("payment.paid")}</p>
              )}
              {o.payment_method === "online" && o.payment_status !== "paid" && o.status !== "cancelled" && (
                <PayButton base={base} order={o} />
              )}
            </li>
          ))}
        </ul>
      )}
    </Screen>
  );
}
