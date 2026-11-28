import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import { money } from "../../shared/format";
import type { Order } from "../../shared/types";
import type { ShopInfo } from "../App";
import { PayButton } from "../components/PayButton";

export function Success({ shop, order, onContinue }: { shop: ShopInfo; order: Order; onContinue: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-8 text-center">
      <span className="mx-rise flex size-24 -rotate-6 items-center justify-center rounded-[30px] border-2 border-[var(--mx-text)] bg-emerald-300 text-ink-950 shadow-[4px_5px_0_var(--mx-text)]">
        <Check className="size-12" strokeWidth={3} />
      </span>
      <h1 className="text-2xl font-extrabold">{t("shop.success")}</h1>
      <p className="text-[var(--mx-hint)]">{t("shop.successHint", { n: order.number })}</p>
      {order.payment_method === "card_transfer" && shop.payment_card_number && (
        <div className="w-full max-w-sm rounded-2xl bg-[var(--mx-bg)] p-4 text-sm">
          {t("shop.payCard", { total: money(order.total), card: shop.payment_card_number })}
          {shop.payment_card_holder && <p className="mt-1 text-[var(--mx-hint)]">{shop.payment_card_holder}</p>}
        </div>
      )}
      {order.payment_method === "online" && (
        <div className="w-full max-w-sm">
          <PayButton base={`/api/shop/${shop.slug}`} order={order} />
        </div>
      )}
      <button
        type="button"
        onClick={onContinue}
        className="mx-cta mt-2 h-12 rounded-full bg-[var(--mx-accent)] px-8 font-bold text-[var(--mx-accent-text)]"
      >
        {t("shop.continue")}
      </button>
    </div>
  );
}
