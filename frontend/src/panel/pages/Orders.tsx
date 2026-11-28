import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Plus, ReceiptText } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import type { Order, OrderStatus, Page } from "../../shared/types";
import { Button, Card, Empty, Spinner } from "../../shared/ui";
import { OrderRow } from "../components/OrderRow";
import { Chip, ChipRow, PageHeader, SearchInput } from "../components/kit";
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
      <PageHeader title={t("orders.title")}>
        <SearchInput value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("orders.searchPlaceholder")} className="w-full sm:w-72" />
        <Link to="/orders/new">
          <Button>
            <Plus className="size-4" /> {t("newOrder.title")}
          </Button>
        </Link>
      </PageHeader>

      <ChipRow>
        {FILTERS.map((f) => (
          <Chip key={f} active={status === f} onClick={() => setParams(f === "all" ? {} : { status: f })}>
            {f === "all" ? t("common.all") : t(`status.${f}`)}
          </Chip>
        ))}
      </ChipRow>

      <Card className="overflow-hidden">
        {orders.isLoading ? (
          <Spinner />
        ) : orders.data?.items.length ? (
          <ul className="rows">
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
