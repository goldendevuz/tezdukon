import { ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { dateTime, money } from "../../shared/format";
import type { Order } from "../../shared/types";
import { Badge, statusTone } from "../../shared/ui";

const NUMBER_BG: Record<Order["status"], string> = {
  new: "bg-lilac",
  confirmed: "bg-aqua",
  delivering: "bg-sun",
  delivered: "bg-mint",
  cancelled: "bg-zinc-200",
};

export function OrderRow({ order }: { order: Order }) {
  const { t } = useTranslation();
  return (
    <li>
      <Link
        to={`/orders/${order.id}`}
        className="group flex items-center gap-3 px-4 py-3.5 transition hover:bg-mist sm:gap-4 sm:px-5 dark:hover:bg-ink-800/60"
      >
        <div className={`tabular flex h-10 min-w-12 shrink-0 -rotate-3 items-center justify-center rounded-xl border-2 border-ink-950 px-1.5 text-sm font-extrabold text-ink-950 transition group-hover:rotate-0 ${NUMBER_BG[order.status]}`}>
          #{order.number}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold">{order.contact_name}</p>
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
        <div className="flex shrink-0 flex-col items-end gap-1 sm:w-32">
          <span className="tabular text-sm font-extrabold sm:text-base">{money(order.total)}</span>
          <span className="sm:hidden">
            <Badge tone={statusTone[order.status]}>{t(`status.${order.status}`)}</Badge>
          </span>
        </div>
        <ChevronRight className="hidden size-4 shrink-0 text-zinc-400 transition group-hover:translate-x-1 sm:block" />
      </Link>
    </li>
  );
}
