import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { money } from "../../shared/format";
import type { Order } from "../../shared/types";
import { shopApi } from "../App";
import { openPayment } from "../telegram";

export function PayButton({ base, order }: { base: string; order: Order }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const pay = useMutation({
    mutationFn: () => shopApi.post<{ paid: boolean; url: string | null }>(`${base}/orders/${order.id}/pay`),
    onSuccess: ({ url }) => {
      if (url) openPayment(url);
      void qc.invalidateQueries({ queryKey: ["my-orders"] });
    },
  });
  if (pay.data?.paid) return <p className="mt-3 text-sm font-bold text-emerald-600">{t("payment.paid")}</p>;
  return (
    <div className="mt-3 w-full">
      <button
        type="button"
        disabled={pay.isPending}
        onClick={() => pay.mutate()}
        className="mx-cta h-12 w-full rounded-full bg-[var(--mx-accent)] px-6 font-bold text-[var(--mx-accent-text)] disabled:opacity-50"
      >
        {t("shop.payNow", { total: money(order.total) })}
      </button>
      {pay.isError && <p className="mt-2 text-sm font-medium text-red-500">{t("shop.payError")}</p>}
    </div>
  );
}
