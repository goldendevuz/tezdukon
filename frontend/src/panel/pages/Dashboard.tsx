import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowRight, Bell, ReceiptText, Send, Truck, Wallet } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { money } from "../../shared/format";
import { currentLocale } from "../../shared/i18n";
import type { Dashboard as DashboardData, Order, Page, Task } from "../../shared/types";
import { Button, Card, Spinner } from "../../shared/ui";
import { useMe } from "../App";
import { CheckInCard } from "../components/CheckInCard";
import { IconBadge, PageHeader, StatTile } from "../components/kit";
import { OrderRow } from "../components/OrderRow";
import { api } from "../session";
import { ProgressBar } from "./Tasks";

export function Dashboard() {
  const { t } = useTranslation();
  const { user, tenant } = useMe();
  const stats = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => api.get<DashboardData>("/api/dashboard"),
    refetchInterval: 30_000,
  });
  const fresh = useQuery({
    queryKey: ["orders", "new"],
    queryFn: () => api.get<Page<Order>>("/api/orders?status=new&limit=8"),
    refetchInterval: 30_000,
  });
  const tasks = useQuery({ queryKey: ["tasks"], queryFn: () => api.get<Task[]>("/api/tasks") });
  const openTasks = (tasks.data ?? []).filter((x) => x.status === "open");
  const link = useMutation({
    mutationFn: () => api.get<{ url: string }>("/api/users/me/telegram-link"),
    onSuccess: ({ url }) => window.open(url, "_blank", "noopener"),
  });

  const s = stats.data;

  return (
    <div className="space-y-6">
      <PageHeader title={t("dashboard.hello", { name: user.full_name.split(" ")[0] })} />

      <CheckInCard />

      {!s ? (
        <Spinner />
      ) : (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          <StatTile accent="sun" icon={<ReceiptText />} label={t("dashboard.ordersToday")} value={s.orders_today} />
          <StatTile accent="mint" icon={<Wallet />} label={t("dashboard.revenueToday")} value={money(s.revenue_today)} />
          <StatTile accent="aqua" icon={<Wallet />} label={t("dashboard.expectedToday")} value={money(s.expected_today)} />
          <StatTile
            hero={s.new_orders > 0}
            icon={<Bell />}
            label={t("dashboard.newOrders")}
            value={s.new_orders}
            to="/orders?status=new"
          />
          <StatTile accent="aqua" icon={<Truck />} label={t("dashboard.delivering")} value={s.delivering} to="/orders?status=delivering" />
        </div>
      )}

      {openTasks.length > 0 && (
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold tracking-tight">{t("tasks.yourTasks")}</h2>
            <Link to="/tasks" className="inline-flex shrink-0 items-center gap-1 text-sm font-extrabold text-brand-600 hover:underline dark:text-brand-300">
              {t("tasks.all")} ({openTasks.length}) <ArrowRight className="size-4" />
            </Link>
          </div>
          <ul className="mt-3 rows">
            {openTasks.slice(0, 3).map((task) => (
              <li key={task.key}>
                <Link to="/tasks" className="flex items-center gap-4 py-3 hover:opacity-80">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">{task.title[currentLocale()]}</p>
                    {task.progress && <ProgressBar done={task.progress.done} total={task.progress.total} className="mt-2" />}
                  </div>
                  {task.progress && (
                    <span className="tabular text-xs font-semibold text-zinc-500">
                      {task.progress.done}/{task.progress.total}
                    </span>
                  )}
                  <ArrowRight className="size-4 shrink-0 text-zinc-400" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-3">
        <Card className="min-w-0 overflow-hidden lg:col-span-2">
          <div className="flex items-center justify-between px-5 pt-4 pb-2">
            <h2 className="text-lg font-extrabold tracking-tight">{t("dashboard.newOrders")}</h2>
            <Link to="/orders" className="inline-flex shrink-0 items-center gap-1 text-sm font-extrabold text-brand-600 hover:underline dark:text-brand-300">
              {t("nav.orders")} <ArrowRight className="size-4" />
            </Link>
          </div>
          {fresh.data?.items.length ? (
            <ul className="rows">
              {fresh.data.items.map((o) => (
                <OrderRow key={o.id} order={o} />
              ))}
            </ul>
          ) : (
            <p className="px-5 pt-2 pb-6 text-sm text-zinc-500">{t("common.empty")}</p>
          )}
        </Card>

        <div className="min-w-0 space-y-4">
          {s && s.pending_payment_checks > 0 && (
            <Alert to="/orders" accent="coral" title={`${t("dashboard.pendingChecks")}: ${s.pending_payment_checks}`} />
          )}
          {s && s.products_without_price > 0 && (
            <Alert
              to="/products?no_price=1"
              accent="sun"
              title={`${t("dashboard.noPrice")}: ${s.products_without_price}`}
              hint={t("dashboard.noPriceHint")}
            />
          )}
          {!user.telegram_id && tenant.bot_username && (
            <Card className="p-5">
              <p className="font-extrabold">{t("dashboard.linkTelegram")}</p>
              <p className="mt-1 text-sm text-zinc-500">{t("dashboard.linkTelegramHint")}</p>
              <Button className="mt-4" variant="secondary" loading={link.isPending} onClick={() => link.mutate()}>
                <Send className="size-4" /> @{tenant.bot_username}
              </Button>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function Alert({ to, title, hint, accent }: { to: string; accent: "sun" | "coral"; title: string; hint?: string }) {
  return (
    <Link to={to} className="block rounded-3xl transition-transform duration-300 hover:-translate-y-1">
      <Card className="flex gap-3 p-4">
        <IconBadge accent={accent}>
          <AlertTriangle />
        </IconBadge>
        <div className="min-w-0">
          <p className="font-extrabold">{title}</p>
          {hint && <p className="mt-0.5 text-sm text-zinc-500">{hint}</p>}
        </div>
      </Card>
    </Link>
  );
}
