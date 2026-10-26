import clsx from "clsx";
import { Minus, Plus, ReceiptText, Search, ShoppingBag } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { money } from "../../shared/format";
import { currentLocale, pick, setLocale } from "../../shared/i18n";
import type { Category, ShopProduct } from "../../shared/types";
import type { ShopInfo } from "../App";
import { setQty, useCart } from "../cart";
import { haptic } from "../telegram";

export interface CatalogData {
  categories: Category[];
  products: ShopProduct[];
}

const TILE_COLORS = ["#efeafe", "#e6f3fa", "#fdf1e3", "#e8f6ee", "#fde9ee", "#eef0f4"];

export function Catalog({
  shop,
  data,
  canOrder,
  onCheckout,
  onOrders,
}: {
  shop: ShopInfo;
  data: CatalogData;
  canOrder: boolean;
  onCheckout: () => void;
  onOrders: () => void;
}) {
  const { t } = useTranslation();
  const cart = useCart();
  const [category, setCategory] = useState<number | null>(null);
  const [q, setQ] = useState("");

  // Faqat mahsuloti bor toifalar
  const categories = useMemo(() => {
    const used = new Set(data.products.map((p) => p.category_id));
    return data.categories.filter((c) => used.has(c.id));
  }, [data]);

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return data.products.filter(
      (p) =>
        (category === null || p.category_id === category) &&
        (!needle || p.name_uz.toLowerCase().includes(needle) || p.name_ru.toLowerCase().includes(needle)),
    );
  }, [data.products, category, q]);

  const byId = useMemo(() => new Map(data.products.map((p) => [p.id, p])), [data.products]);
  const items = Object.entries(cart).filter(([id]) => byId.has(Number(id)));
  const count = items.length;
  const total = items.reduce((s, [id, n]) => s + byId.get(Number(id))!.price * n, 0);

  return (
    <div className="pb-28">
      <header className="sticky top-0 z-10 space-y-3 bg-[var(--mx-bg)] px-4 pt-3 pb-3 shadow-[0_1px_0_var(--mx-sep)]">
        <div className="flex items-center justify-between gap-3">
          <h1 className="truncate text-lg font-extrabold tracking-tight">{shop.name}</h1>
          <div className="flex items-center gap-1">
            {canOrder && (
              <button
                type="button"
                onClick={onOrders}
                aria-label={t("shop.myOrders")}
                className="rounded-full p-2 text-[var(--mx-hint)] active:bg-[var(--mx-bg2)]"
              >
                <ReceiptText className="size-5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setLocale(currentLocale() === "uz" ? "ru" : "uz")}
              className="rounded-full px-2.5 py-1.5 text-xs font-bold uppercase text-[var(--mx-hint)] active:bg-[var(--mx-bg2)]"
            >
              {currentLocale() === "uz" ? "ru" : "uz"}
            </button>
          </div>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--mx-hint)]" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("shop.search")}
            className="h-10 w-full rounded-xl bg-[var(--mx-bg2)] pr-3 pl-9 text-[15px] outline-none placeholder:text-[var(--mx-hint)]"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[null, ...categories.map((c) => c.id)].map((id) => {
            const c = categories.find((x) => x.id === id);
            return (
              <button
                key={id ?? "all"}
                type="button"
                onClick={() => setCategory(id)}
                className={clsx(
                  "rounded-full px-3 py-1 text-[13px] font-semibold leading-5 transition",
                  category === id
                    ? "bg-[var(--mx-accent)] text-[var(--mx-accent-text)]"
                    : "bg-[var(--mx-bg2)] text-[var(--mx-text)]",
                )}
              >
                {c ? pick(c) : t("shop.all")}
              </button>
            );
          })}
        </div>
      </header>

      <div className="grid grid-cols-2 gap-2.5 p-3 sm:grid-cols-3">
        {visible.map((p, i) => (
          <ProductCard key={p.id} product={p} qty={cart[p.id] ?? 0} tint={TILE_COLORS[(p.category_id ?? i) % TILE_COLORS.length]} />
        ))}
      </div>

      {count > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 bg-gradient-to-t from-[var(--mx-bg2)] via-[var(--mx-bg2)] to-transparent px-3 pt-6 pb-[max(12px,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={() => {
              haptic();
              onCheckout();
            }}
            className="flex h-14 w-full items-center gap-3 rounded-2xl bg-[var(--mx-accent)] px-5 text-[var(--mx-accent-text)] shadow-lg active:scale-[0.99]"
          >
            <span className="relative">
              <ShoppingBag className="size-5" />
              <span className="absolute -top-2 -right-2.5 flex size-[18px] items-center justify-center rounded-full bg-[var(--mx-accent-text)] text-[10px] font-bold text-[var(--mx-accent)]">
                {count}
              </span>
            </span>
            <span className="font-bold">{t("shop.checkout")}</span>
            <span className="tabular ml-auto font-bold">{money(total)}</span>
          </button>
        </div>
      )}
    </div>
  );
}

function ProductCard({ product: p, qty, tint }: { product: ShopProduct; qty: number; tint: string }) {
  const { t } = useTranslation();
  const [imgFailed, setImgFailed] = useState(false);
  const step = p.unit === "kg" ? 0.5 : 1;
  const name = pick(p);
  // Rasmi yuklanmagan mahsulot ko'rsatilmaydi
  if (!p.image_url || imgFailed) return null;
  // Omborda qolgandan ko'p tanlab bo'lmaydi
  const max = p.stock_qty ?? Infinity;
  const change = (n: number) => {
    haptic();
    setQty(p.id, Math.min(n, max));
  };

  return (
    <div className={clsx("flex flex-col overflow-hidden rounded-2xl bg-[var(--mx-bg)]", !p.in_stock && "opacity-55")}>
      <div className={clsx("relative", p.image_url ? "aspect-square" : "aspect-[5/3]")} style={{ background: tint }}>
        <img src={p.image_url} alt={name} loading="lazy" onError={() => setImgFailed(true)} className="size-full object-cover" />
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <p className="line-clamp-2 text-[13px] leading-snug font-medium">{name}</p>
        {p.stock_qty !== null && p.in_stock && (
          <p className="text-[11px] text-[var(--mx-hint)]">
            {t("shop.inStock", { n: p.stock_qty })}
          </p>
        )}
        <p className="tabular mt-auto text-[15px] font-extrabold">
          {money(p.price)}
          {p.unit === "kg" && <span className="text-xs font-semibold text-[var(--mx-hint)]"> / {t("common.kg")}</span>}
        </p>
        {!p.in_stock ? (
          <div className="flex h-9 items-center justify-center rounded-xl bg-[var(--mx-bg2)] text-xs font-semibold text-[var(--mx-hint)]">
            {p.stock_status === "unknown" ? t("shop.notEntered") : t("shop.outOfStock")}
          </div>
        ) : qty === 0 ? (
          <button
            type="button"
            onClick={() => change(step)}
            className="flex h-9 items-center justify-center gap-1 rounded-xl bg-[var(--mx-bg2)] text-sm font-bold text-[var(--mx-accent)] active:scale-95"
          >
            <Plus className="size-4" /> {t("shop.add")}
          </button>
        ) : (
          <div className="flex h-9 items-center justify-between rounded-xl bg-[var(--mx-accent)] text-[var(--mx-accent-text)]">
            <button type="button" onClick={() => change(qty - step)} className="flex h-full w-10 items-center justify-center" aria-label="-">
              <Minus className="size-4" />
            </button>
            <span className="tabular text-sm font-bold">
              {qty}
              {p.unit === "kg" ? ` ${t("common.kg")}` : ""}
            </span>
            <button type="button" onClick={() => change(qty + step)} disabled={qty >= max} className="flex h-full w-10 items-center justify-center disabled:opacity-30" aria-label="+">
              <Plus className="size-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
