import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { ArrowLeft, Minus, Plus, Search, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import { ApiError } from "../../shared/api";
import { money, qty as fmtQty } from "../../shared/format";
import { pick } from "../../shared/i18n";
import type { Order, Page, PaymentMethod, Product } from "../../shared/types";
import { Button, Card, Field, Input } from "../../shared/ui";
import { useMe } from "../App";
import { api } from "../session";

interface Line {
  product: Product;
  qty: number;
}

/** Operator telefon orqali qabul qilgan buyurtmani kiritadi. */
export function NewOrder() {
  const { t } = useTranslation();
  const { tenant } = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [form, setForm] = useState({ contact_name: "", contact_phone: "+998 ", address: "", comment: "" });
  const [payment, setPayment] = useState<PaymentMethod>("cash");
  const [error, setError] = useState<string | null>(null);

  const search = new URLSearchParams({ limit: "30" });
  if (q.trim()) search.set("q", q.trim());
  const products = useQuery({
    queryKey: ["products", "order-picker", q],
    queryFn: () => api.get<Page<Product>>(`/api/products?${search}`),
    placeholderData: keepPreviousData,
  });
  const available = (products.data?.items ?? []).filter((p) => p.is_active && p.price > 0);

  const step = (p: Product) => (p.unit === "kg" ? 0.5 : 1);
  const setQty = (p: Product, n: number) =>
    setLines((prev) => {
      const rest = prev.filter((l) => l.product.id !== p.id);
      if (n <= 0) return rest;
      const existing = prev.find((l) => l.product.id === p.id);
      return existing ? prev.map((l) => (l.product.id === p.id ? { ...l, qty: n } : l)) : [...rest, { product: p, qty: n }];
    });
  const qtyOf = (p: Product) => lines.find((l) => l.product.id === p.id)?.qty ?? 0;

  const subtotal = lines.reduce((s, l) => s + Math.round(l.product.price * l.qty), 0);
  const deliveryFee = tenant.free_delivery_km || tenant.delivery_note_uz ? 0 : tenant.delivery_fee;
  const total = subtotal + deliveryFee;

  const create = useMutation({
    mutationFn: () =>
      api.post<Order>("/api/orders", {
        items: lines.map((l) => ({ product_id: l.product.id, qty: String(l.qty) })),
        contact_name: form.contact_name.trim(),
        contact_phone: form.contact_phone.trim(),
        address: form.address.trim(),
        comment: form.comment.trim() || null,
        payment_method: payment,
      }),
    onSuccess: (order) => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      navigate(`/orders/${order.id}`);
    },
    onError: (e) => setError(e instanceof ApiError ? `${t("common.error")} (${e.code})` : t("common.error")),
  });
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  return (
    <div className="space-y-5">
      <Link to="/orders" className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200">
        <ArrowLeft className="size-4" /> {t("orders.title")}
      </Link>
      <h1 className="text-2xl font-bold tracking-tight">{t("newOrder.title")}</h1>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="overflow-hidden lg:col-span-3">
          <div className="border-b border-zinc-100 p-4 dark:border-ink-800">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
              <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("newOrder.search")} className="pl-9" autoFocus />
            </div>
          </div>
          <ul className="max-h-[60vh] divide-y divide-zinc-100 overflow-y-auto dark:divide-ink-800">
            {available.map((p) => {
              const n = qtyOf(p);
              return (
                <li key={p.id} className={clsx("flex items-center gap-3 px-4 py-2.5", n > 0 && "bg-brand-50/50 dark:bg-brand-900/10")}>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{pick(p)}</p>
                    <p className="tabular text-xs text-zinc-500">
                      {money(p.price)}
                      {p.unit === "kg" && ` / ${t("common.kg")}`}
                      {p.stock !== null && ` · ${fmtQty(p.stock, p.unit)}`}
                    </p>
                  </div>
                  {n === 0 ? (
                    <Button size="sm" variant="secondary" onClick={() => setQty(p, step(p))}>
                      <Plus className="size-4" />
                    </Button>
                  ) : (
                    <Stepper value={n} unit={p.unit} onMinus={() => setQty(p, n - step(p))} onPlus={() => setQty(p, n + step(p))} />
                  )}
                </li>
              );
            })}
            {!available.length && <li className="px-4 py-10 text-center text-sm text-zinc-500">{t("common.empty")}</li>}
          </ul>
        </Card>

        <form
          className="space-y-4 lg:col-span-2"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            setError(null);
            create.mutate();
          }}
        >
          <Card className="p-4">
            <h2 className="mb-2 font-bold">{t("orders.items")}</h2>
            {lines.length ? (
              <ul className="space-y-2">
                {lines.map((l) => (
                  <li key={l.product.id} className="flex items-center gap-2 text-sm">
                    <span className="min-w-0 flex-1 truncate">{pick(l.product)}</span>
                    <span className="tabular text-zinc-500">{fmtQty(l.qty, l.product.unit)}</span>
                    <span className="tabular w-24 text-right font-semibold">{money(Math.round(l.product.price * l.qty))}</span>
                    <button type="button" onClick={() => setQty(l.product, 0)} className="p-1 text-zinc-400 hover:text-red-600" aria-label={t("common.cancel")}>
                      <Trash2 className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-zinc-500">{t("newOrder.pickProducts")}</p>
            )}
            <dl className="mt-3 space-y-1 border-t border-zinc-100 pt-3 text-sm dark:border-ink-800">
              <div className="flex justify-between text-zinc-500">
                <dt>{t("orders.delivery")}</dt>
                <dd className="tabular">{money(deliveryFee)}</dd>
              </div>
              <div className="flex justify-between text-base font-bold">
                <dt>{t("orders.total")}</dt>
                <dd className="tabular">{money(total)}</dd>
              </div>
            </dl>
          </Card>

          <Card className="space-y-3 p-4">
            <Field label={t("shop.name")}>
              <Input value={form.contact_name} onChange={set("contact_name")} required />
            </Field>
            <Field label={t("shop.phone")}>
              <Input type="tel" value={form.contact_phone} onChange={set("contact_phone")} required minLength={7} />
            </Field>
            <Field label={t("shop.address")} hint={t("shop.addressHint")}>
              <Input value={form.address} onChange={set("address")} required minLength={3} />
            </Field>
            <Field label={t("orders.comment")}>
              <Input value={form.comment} onChange={set("comment")} />
            </Field>
            <div className="flex rounded-xl bg-zinc-100 p-1 text-sm font-semibold dark:bg-ink-800">
              {(["cash", "card_transfer"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPayment(m)}
                  className={clsx("flex-1 rounded-lg px-3 py-1.5 transition", payment === m ? "bg-white shadow-sm dark:bg-ink-700" : "text-zinc-500")}
                >
                  {t(`payment.${m}`)}
                </button>
              ))}
            </div>
          </Card>

          {error && <p className="text-sm font-medium text-red-600">{error}</p>}
          {subtotal > 0 && subtotal < tenant.min_order_total && (
            <p className="text-sm text-amber-700">{t("shop.minTotal", { total: money(tenant.min_order_total) })}</p>
          )}
          <Button type="submit" size="lg" className="w-full" loading={create.isPending} disabled={!lines.length || subtotal < tenant.min_order_total}>
            {t("newOrder.submit", { total: money(total) })}
          </Button>
        </form>
      </div>
    </div>
  );
}

function Stepper({ value, unit, onMinus, onPlus }: { value: number; unit: "pcs" | "kg"; onMinus: () => void; onPlus: () => void }) {
  return (
    <div className="flex items-center rounded-xl bg-brand-500 text-white">
      <button type="button" onClick={onMinus} className="p-2" aria-label="-">
        <Minus className="size-4" />
      </button>
      <span className="tabular min-w-10 text-center text-sm font-bold">
        {value}
        {unit === "kg" ? " kg" : ""}
      </span>
      <button type="button" onClick={onPlus} className="p-2" aria-label="+">
        <Plus className="size-4" />
      </button>
    </div>
  );
}
