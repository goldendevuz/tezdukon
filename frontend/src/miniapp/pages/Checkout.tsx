import { useMutation } from "@tanstack/react-query";
import clsx from "clsx";
import { Banknote, ChevronLeft, CreditCard, Globe, Minus, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ApiError } from "../../shared/api";
import { money } from "../../shared/format";
import { pickNote } from "../delivery";
import { pick } from "../../shared/i18n";
import type { Order, PaymentMethod, ShopProduct } from "../../shared/types";
import { ensureSession, shopApi, type CustomerInfo, type ShopInfo } from "../App";
import { clearCart, setQty, useCart } from "../cart";
import { canShareContact, canShareLocation, haptic, requestContact, requestLocation } from "../telegram";

export function Checkout({
  shop,
  customer,
  canOrder,
  products,
  onDone,
  onBack,
}: {
  shop: ShopInfo;
  customer: CustomerInfo | null;
  canOrder: boolean;
  products: Map<string, ShopProduct>;
  onDone: (order: Order) => void;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const cart = useCart();
  const [name, setName] = useState(customer?.full_name ?? "");
  const [phone, setPhone] = useState(customer?.phone ?? "+998 ");
  const [address, setAddress] = useState(customer?.address ?? "");
  const [location, setLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [comment, setComment] = useState("");
  const [payment, setPayment] = useState<PaymentMethod>(shop.cash_disabled ? "card_transfer" : "cash");
  const [error, setError] = useState<string | null>(null);

  const sharePhone = async () => {
    const value = await requestContact();
    if (value) {
      haptic("success");
      setPhone(value);
    }
  };
  const shareLocation = async () => {
    const value = await requestLocation();
    if (value) {
      haptic("success");
      setLocation(value);
    }
  };

  const lines = Object.entries(cart)
    .map(([id, qty]) => ({ product: products.get(id), qty }))
    .filter((l): l is { product: ShopProduct; qty: number } => !!l.product);
  const subtotal = lines.reduce((s, l) => s + Math.round(l.product.price * l.qty), 0);
  const deliveryFee = shop.free_delivery_km || shop.delivery_note_uz ? 0 : shop.delivery_fee;
  const note = pickNote(shop);
  const total = subtotal + deliveryFee;
  const belowMin = subtotal < shop.min_order_total;

  const place = useMutation({
    mutationFn: async () => {
      await ensureSession(shop.slug);
      return shopApi.post<Order>(`/api/shop/${shop.slug}/orders`, {
        items: lines.map((l) => ({ product_id: l.product.id, qty: String(l.qty) })),
        contact_name: name.trim(),
        contact_phone: phone.trim(),
        address: address.trim(),
        comment: comment.trim() || null,
        payment_method: payment,
        latitude: location?.latitude ?? null,
        longitude: location?.longitude ?? null,
      });
    },
    onSuccess: (order) => {
      haptic("success");
      clearCart();
      onDone(order);
    },
    onError: (e) => {
      haptic("error");
      const code = e instanceof ApiError ? e.code : null;
      if (code === "phone_required") setError(t("shop.phoneRequired"));
      else if (code === "too_many_orders" || code === "http_429") setError(t("shop.tooMany"));
      else setError(code ? `${t("common.error")} (${code})` : t("common.error"));
    },
  });

  if (!lines.length) {
    return (
      <Screen title={t("shop.cart")} onBack={onBack}>
        <p className="py-16 text-center text-[var(--mx-hint)]">{t("shop.emptyCart")}</p>
      </Screen>
    );
  }

  return (
    <Screen title={t("shop.cart")} onBack={onBack}>
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          place.mutate();
        }}
        className="space-y-3 pb-32"
      >
        <Section>
          <ul className="divide-y divide-[var(--mx-sep)]">
            {lines.map(({ product: p, qty }) => {
              const step = p.unit === "kg" ? 0.5 : 1;
              return (
                <li key={p.id} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-sm font-medium">{pick(p)}</p>
                    <p className="tabular text-sm font-bold">{money(Math.round(p.price * qty))}</p>
                  </div>
                  <div className="flex items-center gap-1 rounded-xl bg-[var(--mx-bg2)]">
                    <button type="button" className="p-2" onClick={() => setQty(p.id, qty - step)} aria-label="-">
                      {qty <= step ? <Trash2 className="size-4 text-red-500" /> : <Minus className="size-4" />}
                    </button>
                    <span className="tabular min-w-6 text-center text-sm font-bold">{qty}</span>
                    <button type="button" className="p-2" onClick={() => setQty(p.id, Math.min(qty + step, p.stock_qty ?? Infinity))} disabled={qty >= (p.stock_qty ?? Infinity)} aria-label="+">
                      <Plus className="size-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </Section>

        <Section title={t("shop.contact")}>
          <div className="space-y-2.5">
            <TextInput placeholder={t("shop.name")} value={name} onChange={setName} required autoComplete="name" />
            <div className="flex gap-2">
              <TextInput placeholder={t("shop.phone")} value={phone} onChange={setPhone} type="tel" autoComplete="tel" required={!customer} />
              {canShareContact && <ShareButton onClick={sharePhone}>{t("shop.sharePhone")}</ShareButton>}
            </div>
            {shop.ask_address && (
              <div className="flex gap-2">
                <TextInput placeholder={`${t("shop.address")} — ${t("shop.addressHint")}`} value={address} onChange={setAddress} minLength={3} />
                {canShareLocation && (
                  <ShareButton onClick={shareLocation}>{location ? t("shop.locationShared") : t("shop.shareLocation")}</ShareButton>
                )}
              </div>
            )}
            <TextInput placeholder={t("shop.comment")} value={comment} onChange={setComment} />
          </div>
        </Section>

        <Section title={t("shop.payment")}>
          <div className="grid gap-2">
            {shop.online_payment && (
              <PayOption
                active={payment === "online"}
                onClick={() => setPayment("online")}
                icon={<Globe className="size-5" />}
                title={t("shop.online")}
                hint={t("shop.onlineHint")}
              />
            )}
            {!shop.cash_disabled && (
              <PayOption active={payment === "cash"} onClick={() => setPayment("cash")} icon={<Banknote className="size-5" />} title={t("shop.cash")} hint={t("shop.cashHint")} />
            )}
            {shop.payment_card_number && (
              <PayOption
                active={payment === "card_transfer"}
                onClick={() => setPayment("card_transfer")}
                icon={<CreditCard className="size-5" />}
                title={t("shop.card")}
                hint={t("shop.cardHint")}
              />
            )}
          </div>
        </Section>

        <Section>
          <dl className="space-y-1.5 text-sm">
            <div className="flex justify-between text-[var(--mx-hint)]">
              <dt>{t("shop.delivery")}</dt>
              <dd className="tabular">{note ? "" : shop.free_delivery_km ? t("shop.freeWithin", { km: shop.free_delivery_km }) : deliveryFee ? money(deliveryFee) : t("shop.free")}</dd>
            </div>
            <div className="flex justify-between text-base font-extrabold">
              <dt>{t("shop.total")}</dt>
              <dd className="tabular">{money(total)}</dd>
            </div>
          </dl>
          {note ? (
            <p className="mt-2 text-xs text-[var(--mx-hint)]">{note}</p>
          ) : (
            shop.free_delivery_km && <p className="mt-2 text-xs text-[var(--mx-hint)]">{t("shop.farDelivery", { km: shop.free_delivery_km })}</p>
          )}
        </Section>

        {error && <p className="px-1 text-sm font-medium text-red-500">{error}</p>}
        {!canOrder && <p className="px-1 text-sm text-[var(--mx-hint)]">{t("shop.openInTelegram")}</p>}

        <div className="fixed inset-x-0 bottom-0 z-20 bg-[var(--mx-bg2)] px-3 pt-2 pb-[max(12px,env(safe-area-inset-bottom))]">
          <button
            type="submit"
            disabled={!canOrder || belowMin || place.isPending}
            className="mx-cta h-14 w-full rounded-full bg-[var(--mx-accent)] text-base font-bold text-[var(--mx-accent-text)] disabled:opacity-50"
          >
            {belowMin ? t("shop.minTotal", { total: money(shop.min_order_total) }) : t("shop.place", { total: money(total) })}
          </button>
        </div>
      </form>
    </Screen>
  );
}

export function Screen({ title, onBack, children }: { title: string; onBack: () => void; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="mx-auto min-h-dvh max-w-2xl">
      <header className="sticky top-0 z-10 flex h-12 items-center gap-1 bg-[var(--mx-bg)] px-2 shadow-[0_1px_0_var(--mx-sep)]">
        <button type="button" onClick={onBack} className="flex items-center gap-0.5 rounded-full p-2 text-sm font-semibold text-[var(--mx-accent)]">
          <ChevronLeft className="size-5" /> {t("shop.back")}
        </button>
        <h1 className="absolute left-1/2 -translate-x-1/2 font-bold">{title}</h1>
      </header>
      <div className="p-3">{children}</div>
    </div>
  );
}

function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="mx-card mx-rise bg-[var(--mx-bg)] px-4 py-3">
      {title && <h2 className="mb-2.5 text-xs font-bold tracking-wide text-[var(--mx-hint)] uppercase">{title}</h2>}
      {children}
    </section>
  );
}

function TextInput({
  value,
  onChange,
  ...rest
}: { value: string; onChange: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  return (
    <input
      {...rest}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-12 w-full rounded-2xl bg-[var(--mx-bg2)] px-3.5 text-[15px] outline-none placeholder:text-[var(--mx-hint)] focus:ring-2 focus:ring-[var(--mx-accent)]"
    />
  );
}

function ShareButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="h-11 shrink-0 rounded-xl bg-[var(--mx-bg2)] px-3 text-[13px] font-semibold text-[var(--mx-accent)]"
    >
      {children}
    </button>
  );
}

function PayOption({
  active,
  onClick,
  icon,
  title,
  hint,
}: {
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
  title: string;
  hint: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(
        "flex items-center gap-3 rounded-xl p-3 text-left ring-2 transition",
        active ? "bg-[var(--mx-bg2)] ring-[var(--mx-accent)]" : "bg-[var(--mx-bg2)] ring-transparent",
      )}
    >
      <span className={active ? "text-[var(--mx-accent)]" : "text-[var(--mx-hint)]"}>{icon}</span>
      <span>
        <span className="block text-sm font-bold">{title}</span>
        <span className="block text-xs text-[var(--mx-hint)]">{hint}</span>
      </span>
    </button>
  );
}
