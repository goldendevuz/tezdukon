import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Banknote, Check, MapPin, MessageSquare, Navigation, Phone, Truck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { dateTime, money } from "../../shared/format";
import type { Order, OrderStatus, Page } from "../../shared/types";
import { Badge, Button, Card, Empty, Spinner, statusTone } from "../../shared/ui";
import { useMe } from "../App";
import { CheckInCard } from "../components/CheckInCard";
import { PageHeader, StatTile } from "../components/kit";
import { submit } from "../offline/outbox";
import { api } from "../session";

/** Yandex Xaritalar havolasi: koordinata bo'lsa — nuqta, bo'lmasa — manzil bo'yicha qidiruv. */
function mapUrl(o: Order, city: string): string {
  if (o.latitude && o.longitude) return `https://yandex.uz/maps/?pt=${o.longitude},${o.latitude}&z=17&l=map`;
  return `https://yandex.uz/maps/?text=${encodeURIComponent(`${o.address}, ${city}`)}`;
}

/** Kuryerning bugungi ishi: biriktirilgan buyurtmalar, yo'lga chiqish, yetkazish, naqd pul. */
export function Deliveries() {
  const { t } = useTranslation();
  const { tenant } = useMe();
  const qc = useQueryClient();

  const active = useQuery({
    queryKey: ["orders", "mine", "active"],
    queryFn: () => api.get<Page<Order>>("/api/orders?mine=true&status=confirmed&status=delivering&limit=100"),
    refetchInterval: 20_000,
  });
  const done = useQuery({
    queryKey: ["orders", "mine", "delivered"],
    queryFn: () => api.get<Page<Order>>("/api/orders?mine=true&status=delivered&limit=100"),
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["orders"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
  };
  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: OrderStatus }) => submit<Order>({ kind: "order.status", orderId: id, status }),
    onSuccess: refresh,
  });
  const markPaid = useMutation({
    mutationFn: (id: string) => submit<Order>({ kind: "order.paid", orderId: id }),
    onSuccess: refresh,
  });

  const today = new Date().toDateString();
  const deliveredToday = (done.data?.items ?? []).filter((o) => o.delivered_at && new Date(o.delivered_at).toDateString() === today);
  const cashToday = deliveredToday
    .filter((o) => o.payment_method === "cash" && o.payment_status === "paid")
    .reduce((s, o) => s + o.total, 0);

  return (
    <div className="space-y-5">
      <PageHeader title={t("deliveries.title")} />
      <CheckInCard />

      <div className="grid grid-cols-3 gap-3">
        <StatTile accent="sun" label={t("deliveries.active")} value={active.data?.total ?? "—"} />
        <StatTile accent="mint" label={t("deliveries.deliveredToday")} value={deliveredToday.length} />
        <StatTile accent="aqua" label={t("deliveries.cashToday")} value={<span className="text-base sm:text-2xl">{money(cashToday)}</span>} />
      </div>

      {active.isLoading ? (
        <Spinner />
      ) : !active.data?.items.length ? (
        <Card>
          <Empty icon={<Truck className="size-10" />} title={t("deliveries.none")}>
            {t("deliveries.noneHint")}
          </Empty>
        </Card>
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
          {active.data.items.map((o) => {
            const busy = (setStatus.isPending && setStatus.variables?.id === o.id) || (markPaid.isPending && markPaid.variables === o.id);
            const cashDue = o.payment_method === "cash" && o.payment_status !== "paid";
            return (
              <Card key={o.id} className="overflow-hidden">
                <div className="flex items-center justify-between gap-2 rule-b px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="text-lg font-extrabold">#{o.number}</span>
                    <Badge tone={statusTone[o.status]}>{t(`status.${o.status}`)}</Badge>
                  </div>
                  <span className="text-xs text-zinc-500">{dateTime(o.created_at)}</span>
                </div>

                <div className="space-y-2.5 px-4 py-3 text-sm">
                  <p className="text-base font-extrabold">{o.contact_name}</p>
                  <p className="flex gap-2">
                    <MapPin className="mt-0.5 size-4 shrink-0 text-zinc-400" /> {o.address}
                  </p>
                  {o.comment && (
                    <p className="flex gap-2 text-zinc-600 dark:text-zinc-400">
                      <MessageSquare className="mt-0.5 size-4 shrink-0 text-zinc-400" /> {o.comment}
                    </p>
                  )}
                  <p className="line-clamp-3 text-zinc-600 dark:text-zinc-400">
                    {o.items.map((i) => `${i.name} × ${Number(i.qty)}`).join(", ")}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="tabular text-xl font-extrabold whitespace-nowrap">{money(o.total)}</span>
                    <Badge tone={cashDue ? "amber" : statusTone[o.payment_status]}>
                      {t(`payment.${o.payment_method}`)} · {t(`payment.${o.payment_status}`)}
                    </Badge>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 px-4 pt-1 pb-4">
                  <a href={`tel:${o.contact_phone}`}>
                    <Button variant="secondary" className="w-full">
                      <Phone className="size-4" /> {t("deliveries.call")}
                    </Button>
                  </a>
                  <a href={mapUrl(o, tenant.name)} target="_blank" rel="noreferrer">
                    <Button variant="secondary" className="w-full">
                      <Navigation className="size-4" /> {t("deliveries.map")}
                    </Button>
                  </a>
                  {o.status === "confirmed" && (
                    <Button className="col-span-2" size="lg" loading={busy} onClick={() => setStatus.mutate({ id: o.id, status: "delivering" })}>
                      <Truck className="size-4" /> {t("deliveries.start")}
                    </Button>
                  )}
                  {o.status === "delivering" && cashDue && (
                    <Button variant="secondary" size="lg" className="col-span-2" loading={busy} onClick={() => markPaid.mutate(o.id)}>
                      <Banknote className="size-4" /> {t("deliveries.cashReceived", { total: money(o.total) })}
                    </Button>
                  )}
                  {o.status === "delivering" && (
                    <Button size="lg" className="col-span-2" loading={busy} onClick={() => setStatus.mutate({ id: o.id, status: "delivered" })}>
                      <Check className="size-4" /> {t("deliveries.delivered")}
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
