import { ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { dateTime, money } from "../../shared/format";
import type { Order } from "../../shared/types";
import { Badge, statusTone } from "../../shared/ui";

export function OrderRow({ order }: { order: Order }) {
  const { t } = useTranslation();
  return (
    <li>
      <Link
        to={`/orders/${order.id}`}
        className="flex items-center gap-4 px-5 py-3.5 transition hover:bg-zinc-50 dark:hover:bg-ink-800/60"
      >
        <div className="tabular w-14 shrink-0 text-sm font-bold text-zinc-400">#{order.number}</div>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 truncate font-semibold">
            {order.contact_name}
            <span className="sm:hidden">
              <Badge tone={statusTone[order.status]}>{t(`status.${order.status}`)}</Badge>
            </span>
          </p>
          <p className="truncate text-xs text-zinc-500">
            {dateTime(order.created_at)} · {order.address}
          </p>
        </div>
        <div className="hidden flex-col items-end gap-1 sm:flex">
          <Badge tone={statusTone[order.status]}>{t(`status.${order.status}`)}</Badge>
          {order.payment_status !== "unpaid" && (
            <Badge tone={statusTone[order.payment_status]}>{t(`payment.${order.payment_status}`)}</Badge>
          )}
        </div>
        <div className="tabular w-28 shrink-0 text-right font-bold">{money(order.total)}</div>
        <ChevronRight className="size-4 shrink-0 text-zinc-300" />
      </Link>
    </li>
  );
}
