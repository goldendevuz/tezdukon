import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, ImageIcon, MapPin, MessageSquare, Phone, Truck, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";
import { ApiError } from "../../shared/api";
import { dateTime, money } from "../../shared/format";
import type { Order, OrderStatus, PaymentStatus, User } from "../../shared/types";
import { Badge, Button, Card, Input, Select, Spinner, statusTone } from "../../shared/ui";
import { isCourierOnly, useMe } from "../App";
import { submit } from "../offline/outbox";
import { api } from "../session";

const NEXT: Partial<Record<OrderStatus, { status: OrderStatus; key: string; icon: typeof Check }[]>> = {
  new: [{ status: "confirmed", key: "orders.confirm", icon: Check }],
  confirmed: [
    { status: "delivering", key: "orders.send", icon: Truck },
    { status: "delivered", key: "orders.delivered", icon: Check },
  ],
  delivering: [{ status: "delivered", key: "orders.delivered", icon: Check }],
};

export function OrderDetail() {
  const { id } = useParams();
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const courierOnly = isCourierOnly(useMe().user);

  const order = useQuery({ queryKey: ["order", id], queryFn: () => api.get<Order>(`/api/orders/${id}`) });
  const users = useQuery({ queryKey: ["users"], queryFn: () => api.get<User[]>("/api/users") });

  const onDone = (o: Order) => {
    qc.setQueryData(["order", id], o);
    qc.invalidateQueries({ queryKey: ["orders"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
    setError(null);
  };
  const onError = (e: Error) =>
    setError(
      e instanceof ApiError && e.code === "insufficient_stock"
        ? t("orders.insufficient", { name: e.message })
        : t("common.error"),
    );

  /** Navbatga qo'yilgan amalda javob o'rniga qurilmadagi (yangilangan) buyurtma. */
  const orCached = async (sent: Promise<Order | null>) => (await sent) ?? qc.getQueryData<Order>(["order", id])!;
  const setStatus = useMutation({
    mutationFn: (status: OrderStatus) => orCached(submit<Order>({ kind: "order.status", orderId: id!, status })),
    onSuccess: onDone,
    onError,
  });
  const patch = useMutation({
    mutationFn: (body: { courier_id?: string | null; payment_status?: PaymentStatus; delivery_fee?: number }) =>
      // To'lov belgisi oflaynda ham ishlaydi; kuryer biriktirish va narx internet talab qiladi
      body.payment_status === "paid"
        ? orCached(submit<Order>({ kind: "order.paid", orderId: id! }))
        : api.patch<Order>(`/api/orders/${id}`, body),
    onSuccess: onDone,
    onError,
  });

  if (!order.data) return <Spinner />;
  const o = order.data;
  const couriers = (users.data ?? []).filter((u) => u.is_active && (u.roles.includes("courier") || u.roles.includes("owner")));
  const final = o.status === "delivered" || o.status === "cancelled";

  return (
    <div className="space-y-5">
      <Link to="/orders" className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200">
        <ArrowLeft className="size-4" /> {t("orders.title")}
      </Link>

      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold tracking-tight">{t("orders.number", { n: o.number })}</h1>
        <Badge tone={statusTone[o.status]}>{t(`status.${o.status}`)}</Badge>
        <span className="text-sm text-zinc-500">{dateTime(o.created_at)}</span>
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-900/30 dark:text-red-300">
          {error}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h2 className="px-5 pt-4 pb-2 font-bold">{t("orders.items")}</h2>
          <ul className="divide-y divide-zinc-100 dark:divide-ink-800">
            {o.items.map((i) => (
              <li key={i.id} className="flex items-center gap-3 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{i.name}</p>
                  <p className="tabular text-xs text-zinc-500">
                    {Number(i.qty)} × {money(i.unit_price)}
                  </p>
                </div>
                <p className="tabular font-semibold">{money(i.line_total)}</p>
              </li>
            ))}
          </ul>
          <dl className="space-y-1.5 border-t border-zinc-100 px-5 py-4 text-sm dark:border-ink-800">
            <Row label={t("orders.subtotal")} value={money(o.subtotal)} />
            {!final && !courierOnly && o.payment_status !== "paid" ? (
              <DeliveryFee key={o.delivery_fee} value={o.delivery_fee} busy={patch.isPending} onSave={(delivery_fee) => patch.mutate({ delivery_fee })} />
            ) : (
              <Row label={t("orders.delivery")} value={money(o.delivery_fee)} />
            )}
            <div className="flex justify-between pt-1 text-base font-bold">
              <dt>{t("orders.total")}</dt>
              <dd className="tabular">{money(o.total)}</dd>
            </div>
          </dl>
        </Card>

        <div className="space-y-4">
          <Card className="space-y-3 p-5 text-sm">
            <h2 className="font-bold">{t("orders.customer")}</h2>
            <p className="font-semibold">{o.contact_name}</p>
            <a href={`tel:${o.contact_phone}`} className="flex items-center gap-2 text-brand-600 dark:text-brand-300">
              <Phone className="size-4" /> {o.contact_phone}
            </a>
            {o.address && (
              <p className="flex gap-2">
                <MapPin className="mt-0.5 size-4 shrink-0 text-zinc-400" /> {o.address}
              </p>
            )}
            {o.comment && (
              <p className="flex gap-2 text-zinc-600 dark:text-zinc-400">
                <MessageSquare className="mt-0.5 size-4 shrink-0 text-zinc-400" /> {o.comment}
              </p>
            )}
          </Card>

          <Card className="space-y-3 p-5 text-sm">
            <div className="flex items-center justify-between">
              <h2 className="font-bold">{t(`payment.${o.payment_method}`)}</h2>
              <Badge tone={statusTone[o.payment_status]}>{t(`payment.${o.payment_status}`)}</Badge>
            </div>
            {o.has_receipt && <Receipt orderId={o.id} />}
            {o.payment_status !== "paid" && o.status !== "cancelled" && (
              <Button
                variant="secondary"
                className="w-full"
                loading={patch.isPending}
                onClick={() => patch.mutate({ payment_status: "paid" })}
              >
                <Check className="size-4" /> {t("orders.markPaid")}
              </Button>
            )}
          </Card>

          <Card className="space-y-2 p-5 text-sm">
            <h2 className="font-bold">{t("orders.courier")}</h2>
            <Select
              value={o.courier?.id ?? ""}
              disabled={final || courierOnly || patch.isPending}
              onChange={(e) => patch.mutate({ courier_id: e.target.value || null })}
            >
              <option value="">{t("orders.noCourier")}</option>
              {couriers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name}
                </option>
              ))}
            </Select>
          </Card>
        </div>
      </div>

      {!final && (
        <div className="sticky bottom-20 z-10 flex flex-wrap gap-2 rounded-2xl bg-white/90 p-3 ring-1 ring-zinc-200/70 backdrop-blur lg:bottom-4 dark:bg-ink-900/90 dark:ring-ink-800">
          {NEXT[o.status]?.filter((n) => !courierOnly || n.status !== "confirmed").map(({ status, key, icon: Icon }) => (
            <Button key={status} size="lg" loading={setStatus.isPending && setStatus.variables === status} onClick={() => setStatus.mutate(status)}>
              <Icon className="size-4" /> {t(key)}
            </Button>
          ))}
          {!courierOnly && (
          <Button
            size="lg"
            variant="danger"
            className="ml-auto"
            onClick={() => window.confirm(t("orders.cancelConfirm")) && setStatus.mutate("cancelled")}
          >
            <X className="size-4" /> {t("orders.cancel")}
          </Button>
          )}
        </div>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
      <dt>{label}</dt>
      <dd className="tabular">{value}</dd>
    </div>
  );
}

/** Mijoz bilan kelishilgan yetkazish haqi. Saqlanganda mijozga botda xabar boradi. */
function DeliveryFee({ value, busy, onSave }: { value: number; busy: boolean; onSave: (fee: number) => void }) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(String(value));
  const next = Number(draft.replace(/\D/g, "")) || 0;
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-zinc-500">{t("orders.delivery")}</dt>
      <dd className="flex items-center gap-2">
        <Input aria-label={t("orders.delivery")} inputMode="numeric" value={draft} onChange={(e) => setDraft(e.target.value)} className="tabular h-9 w-32 text-right" />
        {next !== value && (
          <Button size="sm" loading={busy} onClick={() => onSave(next)}>
            {t("orders.saveFee")}
          </Button>
        )}
      </dd>
    </div>
  );
}

function Receipt({ orderId }: { orderId: string }) {
  const { t } = useTranslation();
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let objectUrl: string | null = null;
    api.raw(`/api/orders/${orderId}/receipt`).then(async (res) => {
      if (!res.ok) return;
      objectUrl = URL.createObjectURL(await res.blob());
      setUrl(objectUrl);
    });
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [orderId]);

  return url ? (
    <a href={url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl ring-1 ring-zinc-200 dark:ring-ink-700">
      <img src={url} alt={t("orders.receipt")} className="max-h-72 w-full object-contain" />
    </a>
  ) : (
    <div className="flex items-center gap-2 text-zinc-500">
      <ImageIcon className="size-4" /> {t("orders.receipt")}…
    </div>
  );
}
