import { CheckCircle2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { money } from "../../shared/format";
import type { Order } from "../../shared/types";
import type { ShopInfo } from "../App";

export function Success({ shop, order, onContinue }: { shop: ShopInfo; order: Order; onContinue: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-8 text-center">
      <CheckCircle2 className="size-16 text-emerald-500" strokeWidth={1.5} />
      <h1 className="text-xl font-extrabold">{t("shop.success")}</h1>
      <p className="text-[var(--mx-hint)]">{t("shop.successHint", { n: order.number })}</p>
      {order.payment_method === "card_transfer" && shop.payment_card_number && (
        <div className="w-full max-w-sm rounded-2xl bg-[var(--mx-bg)] p-4 text-sm">
          {t("shop.payCard", { total: money(order.total), card: shop.payment_card_number })}
          {shop.payment_card_holder && <p className="mt-1 text-[var(--mx-hint)]">{shop.payment_card_holder}</p>}
        </div>
      )}
      <button
        type="button"
        onClick={onContinue}
        className="mt-2 h-12 rounded-2xl bg-[var(--mx-accent)] px-8 font-bold text-[var(--mx-accent-text)]"
      >
        OK
      </button>
    </div>
  );
}
