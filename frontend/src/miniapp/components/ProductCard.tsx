import clsx from "clsx";
import { Minus, Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { money } from "../../shared/format";
import { pick } from "../../shared/i18n";
import type { ShopProduct } from "../../shared/types";
import { setQty } from "../cart";
import { haptic } from "../telegram";

export const stepOf = (p: ShopProduct) => (p.unit === "kg" ? 0.5 : 1);

/** Omborda qolgandan ko'p tanlab bo'lmaydi. */
export function changeQty(p: ShopProduct, next: number) {
  haptic();
  setQty(p.id, Math.min(next, p.stock_qty ?? Infinity));
}

export function ProductImage({ product, className, onBroken }: { product: ShopProduct; className?: string; onBroken?: () => void }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <div className={clsx("mx-img overflow-hidden", loaded && "loaded", className)}>
      <img
        src={product.image_url ?? ""}
        alt={pick(product)}
        loading="lazy"
        onLoad={() => setLoaded(true)}
        onError={onBroken}
        className={clsx("size-full object-contain transition-opacity duration-500", loaded ? "opacity-100" : "opacity-0")}
      />
    </div>
  );
}

export function Stepper({ product: p, qty, large }: { product: ShopProduct; qty: number; large?: boolean }) {
  const { t } = useTranslation();
  const step = stepOf(p);
  const size = large ? "h-14 text-lg" : "h-10 text-sm";
  if (!qty) {
    return (
      <button type="button" onClick={() => changeQty(p, step)} className={clsx("mx-press flex w-full items-center justify-center gap-1.5 rounded-2xl bg-[var(--mx-soft)] font-extrabold text-[var(--mx-accent)]", size)}>
        <Plus className="size-4" strokeWidth={3} /> {t("shop.add")}
      </button>
    );
  }
  return (
    <div className={clsx("mx-pop flex w-full items-center justify-between rounded-2xl bg-[var(--mx-accent)] font-extrabold text-[var(--mx-accent-text)]", size)}>
      <button type="button" aria-label="-" onClick={() => changeQty(p, qty - step)} className="flex h-full w-12 items-center justify-center">
        <Minus className="size-4" strokeWidth={3} />
      </button>
      <span className="tabular">
        {qty}
        {p.unit === "kg" ? ` ${t("common.kg")}` : ""}
      </span>
      <button type="button" aria-label="+" disabled={qty >= (p.stock_qty ?? Infinity)} onClick={() => changeQty(p, qty + step)} className="flex h-full w-12 items-center justify-center disabled:opacity-30">
        <Plus className="size-4" strokeWidth={3} />
      </button>
    </div>
  );
}

export function ProductCard({ product: p, qty, onOpen, className }: { product: ShopProduct; qty: number; onOpen: (p: ShopProduct) => void; className?: string }) {
  const { t } = useTranslation();
  const [broken, setBroken] = useState(false);
  // Rasmi ochilmaydigan mahsulot ko'rsatilmaydi
  if (!p.image_url || broken) return null;
  return (
    <article className={clsx("mx-card mx-rise flex flex-col p-2", className)}>
      <button type="button" onClick={() => onOpen(p)} className="mx-press relative text-left">
        <ProductImage product={p} onBroken={() => setBroken(true)} className="aspect-square rounded-2xl p-2" />
        <p className="tabular mt-2 px-1 text-[17px] leading-tight font-extrabold">
          {money(p.price)}
          {p.unit === "kg" && <span className="text-xs font-semibold text-[var(--mx-hint)]"> / {t("common.kg")}</span>}
        </p>
        <p className="mt-1 line-clamp-2 h-9 px-1 text-[13px] leading-snug text-[var(--mx-hint)]">{pick(p)}</p>
      </button>
      <div className="mt-2">
        <Stepper product={p} qty={qty} />
      </div>
    </article>
  );
}
