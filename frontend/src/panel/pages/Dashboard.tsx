import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowRight, Bell, ReceiptText, Send, Truck, Wallet } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { money } from "../../shared/format";
import { currentLocale } from "../../shared/i18n";
import type { Dashboard as DashboardData, Order, Page, Task } from "../../shared/types";
import { Button, Card, Spinner } from "../../shared/ui";
import { useMe } from "../App";
import { CheckInCard } from "../components/CheckInCard";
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
      <h1 className="text-2xl font-bold tracking-tight">
        {t("dashboard.hello", { name: user.full_name.split(" ")[0] })}
      </h1>

      <CheckInCard />

      {!s ? (
        <Spinner />
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat icon={<ReceiptText />} label={t("dashboard.ordersToday")} value={String(s.orders_today)} />
          <Stat icon={<Wallet />} label={t("dashboard.revenueToday")} value={money(s.revenue_today)} />
          <Stat
            icon={<Bell />}
            label={t("dashboard.newOrders")}
            value={String(s.new_orders)}
            accent={s.new_orders > 0}
            to="/orders?status=new"
          />
          <Stat icon={<Truck />} label={t("dashboard.delivering")} value={String(s.delivering)} to="/orders?status=delivering" />
        </div>
      )}

      {openTasks.length > 0 && (
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-bold">{t("tasks.yourTasks")}</h2>
            <Link to="/tasks" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 dark:text-brand-300">
              {t("tasks.all")} ({openTasks.length}) <ArrowRight className="size-4" />
            </Link>
          </div>
          <ul className="mt-3 divide-y divide-zinc-100 dark:divide-ink-800">
            {openTasks.slice(0, 3).map((task) => (
              <li key={task.key}>
                <Link to="/tasks" className="flex items-center gap-4 py-3 hover:opacity-80">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{task.title[currentLocale()]}</p>
                    {task.progress && <ProgressBar done={task.progress.done} total={task.progress.total} className="mt-2" />}
                  </div>
                  {task.progress && (
                    <span className="tabular text-xs font-semibold text-zinc-500">
                      {task.progress.done}/{task.progress.total}
                    </span>
                  )}
                  <ArrowRight className="size-4 shrink-0 text-zinc-300" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex items-center justify-between px-5 pt-4 pb-2">
            <h2 className="font-bold">{t("dashboard.newOrders")}</h2>
            <Link to="/orders" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 dark:text-brand-300">
              {t("nav.orders")} <ArrowRight className="size-4" />
            </Link>
          </div>
          {fresh.data?.items.length ? (
            <ul className="divide-y divide-zinc-100 dark:divide-ink-800">
              {fresh.data.items.map((o) => (
                <OrderRow key={o.id} order={o} />
              ))}
            </ul>
          ) : (
            <p className="px-5 pt-2 pb-6 text-sm text-zinc-500">{t("common.empty")}</p>
          )}
        </Card>

        <div className="space-y-4">
          {s && s.pending_payment_checks > 0 && (
            <Alert to="/orders" tone="amber" title={`${t("dashboard.pendingChecks")}: ${s.pending_payment_checks}`} />
          )}
          {s && s.products_without_price > 0 && (
            <Alert
              to="/products?no_price=1"
              tone="amber"
              title={`${t("dashboard.noPrice")}: ${s.products_without_price}`}
              hint={t("dashboard.noPriceHint")}
            />
          )}
          {!user.telegram_id && tenant.bot_username && (
            <Card className="p-5">
              <p className="font-semibold">{t("dashboard.linkTelegram")}</p>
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

function Stat({
  icon,
  label,
  value,
  accent,
  to,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  accent?: boolean;
  to?: string;
}) {
  const body = (
    <Card className={accent ? "bg-brand-gradient p-4 text-white ring-0" : "p-4 transition hover:ring-zinc-300 dark:hover:ring-ink-700"}>
      <div className={accent ? "text-white/80 [&>svg]:size-5" : "text-brand-500 [&>svg]:size-5"}>{icon}</div>
      <p className={`mt-3 text-xs font-semibold ${accent ? "text-white/80" : "text-zinc-500"}`}>{label}</p>
      <p className="tabular mt-0.5 text-xl font-bold tracking-tight sm:text-2xl">{value}</p>
    </Card>
  );
  return to ? <Link to={to}>{body}</Link> : body;
}

function Alert({ to, title, hint }: { to: string; tone: "amber"; title: string; hint?: string }) {
  return (
    <Link
      to={to}
      className="flex gap-3 rounded-2xl bg-amber-50 p-4 text-amber-900 ring-1 ring-amber-200/70 transition hover:ring-amber-300 dark:bg-amber-900/20 dark:text-amber-200 dark:ring-amber-900/50"
    >
      <AlertTriangle className="mt-0.5 size-5 shrink-0" />
      <div>
        <p className="font-semibold">{title}</p>
        {hint && <p className="mt-0.5 text-sm opacity-80">{hint}</p>}
      </div>
    </Link>
  );
}
