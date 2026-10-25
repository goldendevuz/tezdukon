import { keepPreviousData, useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { Plus, ReceiptText, Search } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import type { Order, OrderStatus, Page } from "../../shared/types";
import { Button, Card, Empty, Input, Spinner } from "../../shared/ui";
import { OrderRow } from "../components/OrderRow";
import { api } from "../session";

const FILTERS: (OrderStatus | "all")[] = ["all", "new", "confirmed", "delivering", "delivered", "cancelled"];

export function Orders() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const status = (params.get("status") as OrderStatus | null) ?? "all";
  const [q, setQ] = useState("");

  const query = new URLSearchParams({ limit: "100" });
  if (status !== "all") query.set("status", status);
  if (q.trim()) query.set("q", q.trim());

  const orders = useQuery({
    queryKey: ["orders", status, q],
    queryFn: () => api.get<Page<Order>>(`/api/orders?${query}`),
    placeholderData: keepPreviousData,
    refetchInterval: 20_000,
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">{t("orders.title")}</h1>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <Link to="/orders/new">
            <Button>
              <Plus className="size-4" /> {t("newOrder.title")}
            </Button>
          </Link>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("orders.searchPlaceholder")}
            className="pl-9"
            type="search"
          />
        </div>
        </div>
      </div>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setParams(f === "all" ? {} : { status: f })}
            className={clsx(
              "rounded-full px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap transition",
              status === f
                ? "bg-ink-950 text-white dark:bg-white dark:text-ink-950"
                : "bg-white text-zinc-600 ring-1 ring-zinc-200 hover:bg-zinc-50 dark:bg-ink-900 dark:text-zinc-400 dark:ring-ink-800",
            )}
          >
            {f === "all" ? t("common.all") : t(`status.${f}`)}
          </button>
        ))}
      </div>

      <Card className="overflow-hidden">
        {orders.isLoading ? (
          <Spinner />
        ) : orders.data?.items.length ? (
          <ul className="divide-y divide-zinc-100 dark:divide-ink-800">
            {orders.data.items.map((o) => (
              <OrderRow key={o.id} order={o} />
            ))}
          </ul>
        ) : (
          <Empty icon={<ReceiptText className="size-10" />} title={t("common.empty")} />
        )}
      </Card>
    </div>
  );
}
