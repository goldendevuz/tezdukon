import clsx from "clsx";
import { CalendarClock, ChevronRight, Home, LayoutGrid, ReceiptText, Search, ShoppingBag, X } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { money } from "../../shared/format";
import { currentLocale, pick, setLocale } from "../../shared/i18n";
import type { Category, ShopProduct } from "../../shared/types";
import type { ShopInfo } from "../App";
import { useCart } from "../cart";
import { ProductCard } from "../components/ProductCard";
import { ProductSheet } from "../components/ProductSheet";
import { pickNote } from "../delivery";
import { haptic } from "../telegram";

export interface CatalogData {
  categories: Category[];
  products: ShopProduct[];
}

const TILES = ["#ffe7a8", "#c9f4e4", "#ffd5d5", "#ddd2ff", "#cdeafd", "#ffdcc2"];
const RAIL = 10;

export function Catalog({
  shop,
  data,
  canOrder,
  onCheckout,
  onOrders,
  hasBooking,
  onBooking,
}: {
  shop: ShopInfo;
  data: CatalogData;
  canOrder: boolean;
  onCheckout: () => void;
  onOrders: () => void;
  hasBooking: boolean;
  onBooking: () => void;
}) {
  const { t } = useTranslation();
  const cart = useCart();
  const [tab, setTab] = useState<"home" | "catalog">("home");
  const [category, setCategory] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  const note = pickNote(shop);
  const byId = useMemo(() => new Map(data.products.map((p) => [p.id, p])), [data.products]);
  // Faqat mahsuloti bor toifalar, har biri o'z mahsulotlari bilan
  const groups = useMemo(
    () =>
      data.categories
        .map((c) => ({ category: c, products: data.products.filter((p) => p.category_id === c.id && p.image_url) }))
        .filter((g) => g.products.length),
    [data],
  );

  // Toifasiz mahsulotlar (yoki hech qanday toifa bo'lmasa) ham ko'rinsin
  const loose = useMemo(() => data.products.filter((p) => !p.category_id && p.image_url), [data.products]);

  const needle = q.trim().toLowerCase();
  const grid = !!needle || tab === "catalog" || groups.length === 0;
  const visible = data.products.filter(
    (p) =>
      (needle || category === null || p.category_id === category) &&
      (!needle || p.name_uz.toLowerCase().includes(needle) || p.name_ru.toLowerCase().includes(needle)),
  );

  const items = Object.entries(cart).filter(([id]) => byId.has(id));
  const total = items.reduce((s, [id, n]) => s + Math.round(byId.get(id)!.price * n), 0);
  const opened = openId ? byId.get(openId) : undefined;

  const showCategory = (id: string | null) => {
    haptic();
    setQ("");
    setCategory(id);
    setTab("catalog");
    window.scrollTo({ top: 0 });
  };
  const open = (p: ShopProduct) => {
    haptic();
    setOpenId(p.id);
  };
  const checkout = () => {
    haptic();
    onCheckout();
  };

  return (
    <div className={clsx("mx-auto max-w-6xl", items.length ? "pb-44" : "pb-24")}>
      <header className="sticky top-0 z-20 rounded-b-[28px] bg-[linear-gradient(135deg,#7b3fe8,#4f5bdb_55%,#1593b8)] px-4 pt-3 pb-4 text-white shadow-lg">
        <div className="flex items-center justify-between gap-3">
          <h1 className="truncate text-xl font-extrabold tracking-tight">{shop.name}</h1>
          <button type="button" onClick={() => setLocale(currentLocale() === "uz" ? "ru" : "uz")} className="mx-press rounded-full bg-white/20 px-3 py-1.5 text-xs font-extrabold uppercase">
            {currentLocale() === "uz" ? "ru" : "uz"}
          </button>
        </div>
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-[#76728c]" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("shop.search")}
            className="h-12 w-full rounded-2xl bg-white pr-10 pl-11 text-[15px] font-medium text-[#17132e] outline-none placeholder:text-[#76728c] [&::-webkit-search-cancel-button]:hidden"
          />
          {q && (
            <button type="button" onClick={() => setQ("")} aria-label={t("shop.back")} className="absolute top-1/2 right-3 -translate-y-1/2 text-[#76728c]">
              <X className="size-5" />
            </button>
          )}
        </div>
      </header>

      {!grid && (
        <>
          <div className="mx-rail gap-3 px-3.5 pt-4">
            <Banner
              className="bg-[linear-gradient(120deg,#ffc93c,#ff8a4c)] text-[#17132e]"
              emoji="🛵"
              title={note ? t("shop.bannerDelivery") : shop.free_delivery_km ? t("shop.bannerFreeWithin", { km: shop.free_delivery_km }) : shop.delivery_fee ? t("shop.bannerDelivery") : t("shop.bannerFreeDelivery")}
              text={note ?? (shop.free_delivery_km ? t("shop.bannerFar") : shop.delivery_fee ? money(shop.delivery_fee) : t("shop.bannerDeliveryText"))}
            />
            <Banner className="bg-[linear-gradient(120deg,#19d3a5,#1593b8)] text-white" emoji="💵" title={t("shop.bannerPay")} text={t("shop.cashHint")} />
            <Banner className="bg-[linear-gradient(120deg,#ff6b8b,#8b4dff)] text-white" emoji="🛍️" title={t("shop.bannerRange", { n: data.products.length })} text={t("shop.bannerRangeText")} />
          </div>

          <div className="grid grid-cols-4 gap-2 px-3.5 pt-5 md:grid-cols-8">
            {groups.map(({ category: c, products }, i) => (
              <button key={c.id} type="button" onClick={() => showCategory(c.id)} className="mx-press mx-rise flex flex-col items-center gap-1.5" style={{ animationDelay: `${i * 50}ms` }}>
                <span className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-[24px] p-2" style={{ background: TILES[i % TILES.length] }}>
                  <img src={products[0].image_url ?? ""} alt="" loading="lazy" className="size-full rounded-2xl bg-white object-contain p-1" />
                </span>
                <span className="line-clamp-2 text-center text-[11px] leading-tight font-bold">{pick(c)}</span>
              </button>
            ))}
          </div>

          {groups.map(({ category: c, products }) => (
            <section key={c.id} className="pt-6">
              <div className="flex items-center justify-between gap-3 px-4">
                <h2 className="text-lg font-extrabold tracking-tight">{pick(c)}</h2>
                <button type="button" onClick={() => showCategory(c.id)} className="flex shrink-0 items-center text-sm font-bold text-[var(--mx-accent)]">
                  {t("shop.all")} <ChevronRight className="size-4" />
                </button>
              </div>
              <div className="mx-rail gap-3 px-3.5 pt-3 pb-2">
                {products.slice(0, RAIL).map((p) => (
                  <ProductCard key={p.id} product={p} qty={cart[p.id] ?? 0} onOpen={open} className="w-40" />
                ))}
              </div>
            </section>
          ))}

          {loose.length > 0 && (
            <section className="pt-6">
              <div className="flex items-center justify-between gap-3 px-4">
                <h2 className="text-lg font-extrabold tracking-tight">{t("shop.other")}</h2>
                <button type="button" onClick={() => showCategory(null)} className="flex shrink-0 items-center text-sm font-bold text-[var(--mx-accent)]">
                  {t("shop.all")} <ChevronRight className="size-4" />
                </button>
              </div>
              <div className="mx-rail gap-3 px-3.5 pt-3 pb-2">
                {loose.slice(0, RAIL).map((p) => (
                  <ProductCard key={p.id} product={p} qty={cart[p.id] ?? 0} onOpen={open} className="w-40" />
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {grid && (
        <>
          {!needle && (
            <div className="mx-rail gap-2 px-3.5 pt-3">
              {[null, ...groups.map((g) => g.category)].map((c) => (
                <button
                  key={c?.id ?? "all"}
                  type="button"
                  onClick={() => showCategory(c?.id ?? null)}
                  className={clsx("mx-press rounded-full px-4 py-2 text-[13px] font-extrabold", category === (c?.id ?? null) ? "bg-[var(--mx-accent)] text-[var(--mx-accent-text)]" : "bg-[var(--mx-bg)]")}
                >
                  {c ? pick(c) : t("shop.all")}
                </button>
              ))}
            </div>
          )}
          {visible.some((p) => p.image_url) ? (
            <div className="grid grid-cols-2 gap-3 p-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {visible.map((p) => (
                <ProductCard key={p.id} product={p} qty={cart[p.id] ?? 0} onOpen={open} />
              ))}
            </div>
          ) : (
            <p className="px-6 py-20 text-center text-[var(--mx-hint)]">🔍 {t("shop.nothingFound")}</p>
          )}
        </>
      )}

      <div className="fixed inset-x-0 bottom-0 z-30">
        {items.length > 0 && (
          <div className="px-3 pb-2">
            <button key={total} type="button" onClick={checkout} className="mx-cta mx-auto flex h-14 w-full max-w-lg items-center gap-3 rounded-2xl bg-[var(--mx-accent)] px-5 font-extrabold text-[var(--mx-accent-text)]">
              <ShoppingBag className="size-5" />
              <span>{t("shop.checkout")}</span>
              <span className="tabular ml-auto">{money(total)}</span>
            </button>
          </div>
        )}
        <nav className="mx-auto grid max-w-6xl grid-cols-4 rounded-t-3xl bg-[var(--mx-bg)] pt-1.5 pb-[max(6px,env(safe-area-inset-bottom))] shadow-[0_-4px_20px_rgb(20_10_60/0.12)]">
          <Tab active={tab === "home" && !needle} icon={<Home className="size-6" />} label={t("shop.home")} onClick={() => { setQ(""); setTab("home"); window.scrollTo({ top: 0 }); }} />
          <Tab active={grid} icon={<LayoutGrid className="size-6" />} label={t("shop.catalog")} onClick={() => showCategory(null)} />
          <Tab icon={<ShoppingBag className="size-6" />} label={t("shop.cart")} badge={items.length} onClick={checkout} />
          <Tab icon={<ReceiptText className="size-6" />} label={t("shop.orders")} disabled={!canOrder} onClick={onOrders} />
          {hasBooking && <Tab icon={<CalendarClock className="size-6" />} label={t("booking.tab")} disabled={!canOrder} onClick={onBooking} />}
        </nav>
      </div>

      {opened && <ProductSheet product={opened} qty={cart[opened.id] ?? 0} onClose={() => setOpenId(null)} />}
    </div>
  );
}

function Banner({ title, text, emoji, className }: { title: string; text: string; emoji: string; className: string }) {
  return (
    <div className={clsx("relative flex h-32 w-[82%] max-w-sm flex-col justify-center overflow-hidden rounded-[26px] px-5", className)}>
      <span aria-hidden="true" className="mx-float absolute -right-1 bottom-1 text-7xl">{emoji}</span>
      <p className="max-w-[70%] text-xl leading-tight font-extrabold">{title}</p>
      <p className="mt-1 max-w-[68%] text-xs font-semibold opacity-85">{text}</p>
    </div>
  );
}

function Tab({ icon, label, active, badge, disabled, onClick }: { icon: ReactNode; label: string; active?: boolean; badge?: number; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={clsx("mx-press flex flex-col items-center gap-0.5 py-1 text-[11px] font-bold disabled:opacity-40", active ? "text-[var(--mx-accent)]" : "text-[var(--mx-hint)]")}>
      <span className="relative">
        {icon}
        {!!badge && (
          <span key={badge} className="mx-pop absolute -top-1.5 -right-2.5 flex min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] leading-[18px] font-extrabold text-white">{badge}</span>
        )}
      </span>
      {label}
    </button>
  );
}
