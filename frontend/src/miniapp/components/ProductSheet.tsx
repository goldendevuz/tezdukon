import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { money } from "../../shared/format";
import { currentLocale, pick } from "../../shared/i18n";
import type { ShopProduct } from "../../shared/types";
import { ProductImage, Stepper } from "./ProductCard";

/** Mahsulot haqida pastdan chiqadigan oyna. */
export function ProductSheet({ product: p, qty, onClose }: { product: ShopProduct; qty: number; onClose: () => void }) {
  const { t } = useTranslation();
  const description = currentLocale() === "ru" ? p.description_ru : p.description_uz;
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={pick(p)}>
      <button type="button" aria-label={t("shop.back")} onClick={onClose} className="mx-fade absolute inset-0 bg-black/55" />
      <div className="mx-sheet relative max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-[32px] bg-[var(--mx-bg)] p-4 pb-[max(16px,env(safe-area-inset-bottom))]">
        <button type="button" onClick={onClose} aria-label={t("shop.back")} className="mx-press absolute top-5 right-5 z-10 flex size-10 items-center justify-center rounded-full bg-black/10">
          <X className="size-5 text-[#17132e]" />
        </button>
        <ProductImage product={p} className="aspect-square max-h-[46dvh] w-full rounded-3xl p-4" />
        <p className="tabular mt-4 text-3xl font-extrabold">
          {money(p.price)}
          {p.unit === "kg" && <span className="text-base font-semibold text-[var(--mx-hint)]"> / {t("common.kg")}</span>}
        </p>
        <h2 className="mt-1 text-lg leading-snug font-bold">{pick(p)}</h2>
        {description && <p className="mt-2 leading-relaxed text-[var(--mx-hint)]">{description}</p>}
        <div className="mt-5">
          <Stepper product={p} qty={qty} large />
        </div>
      </div>
    </div>
  );
}
