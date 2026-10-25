import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { money } from "../../shared/format";
import type { DailyReport, ExpenseCategory } from "../../shared/types";
import { Badge, Button, Card, Field, Input, Select, Spinner } from "../../shared/ui";
import { useMe } from "../App";
import { dateLabel, shiftDay, todayIn } from "../hr";
import { api } from "../session";

const CATEGORIES: ExpenseCategory[] = ["fuel", "salary", "rent", "packaging", "repair", "other"];

export function Reports() {
  const { t } = useTranslation();
  const { tenant } = useMe();
  const today = todayIn(tenant.timezone);
  const [date, setDate] = useState(today);

  const report = useQuery({
    queryKey: ["report", date],
    queryFn: () => api.get<DailyReport>(`/api/reports/daily?date=${date}`),
  });
  const r = report.data;

  const btn = "rounded-xl p-2 text-zinc-600 ring-1 ring-zinc-200 transition hover:bg-zinc-50 disabled:opacity-40 dark:text-zinc-300 dark:ring-ink-700 dark:hover:bg-ink-800";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t("reports.title")}</h1>
          <p className="text-sm text-zinc-500">{dateLabel(date)}</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className={btn} aria-label={t("common.prev")} onClick={() => setDate(shiftDay(date, -1))}>
            <ChevronLeft className="size-4" />
          </button>
          <Input type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} className="w-40" />
          <button type="button" className={btn} aria-label={t("common.next")} disabled={date >= today} onClick={() => setDate(shiftDay(date, 1))}>
            <ChevronRight className="size-4" />
          </button>
          {date !== today && (
            <Button size="sm" variant="secondary" onClick={() => setDate(today)}>
              {t("reports.today")}
            </Button>
          )}
        </div>
      </div>

      {!r ? (
        <Spinner />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label={t("reports.ordersCreated")} value={String(r.orders_created)} hint={r.orders_cancelled ? t("reports.cancelled", { n: r.orders_cancelled }) : undefined} />
            <Stat label={t("reports.delivered")} value={String(r.delivered)} hint={`${t("reports.revenue")}: ${money(r.revenue_delivered)}`} />
            <Stat label={t("reports.cash")} value={money(r.cash_collected)} />
            <Stat label={t("reports.card")} value={money(r.card_collected)} />
            <Stat label={t("reports.unpaid")} value={money(r.unpaid_delivered)} tone={r.unpaid_delivered > 0 ? "warn" : undefined} />
            <Stat label={t("reports.expenses")} value={money(r.expenses_total)} />
            <Stat label={t("reports.netCash")} value={money(r.net_cash)} hint={t("reports.netHint")} accent className="col-span-2" />
          </div>
          <p className="text-sm text-zinc-500">{t("reports.present", { n: r.present, total: r.staff_total })}</p>

          {r.couriers.length > 0 && (
            <Card className="overflow-hidden">
              <h2 className="px-4 pt-4 pb-2 font-bold sm:px-5">{t("reports.couriers")}</h2>
              <ul className="divide-y divide-zinc-100 dark:divide-ink-800">
                {r.couriers.map((c) => (
                  <li key={c.user_id ?? "none"} className="flex items-center gap-3 px-4 py-3 text-sm sm:px-5">
                    <span className="min-w-0 flex-1 truncate font-medium">{c.name ?? "—"}</span>
                    <span className="text-zinc-500">{t("reports.deliveredN", { n: c.delivered })}</span>
                    <span className="tabular w-28 text-right font-semibold">{money(c.cash)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Expenses report={r} date={date} />
        </>
      )}
    </div>
  );
}

function Stat({ label, value, hint, tone, accent, className }: { label: string; value: string; hint?: string; tone?: "warn"; accent?: boolean; className?: string }): ReactNode {
  return (
    <Card className={clsx("p-4", accent && "bg-brand-gradient text-white ring-0", className)}>
      <p className={clsx("text-xs font-semibold", accent ? "text-white/80" : "text-zinc-500")}>{label}</p>
      <p className={clsx("tabular mt-1 text-lg font-bold sm:text-2xl", tone === "warn" && "text-amber-600")}>{value}</p>
      {hint && <p className={clsx("mt-0.5 text-xs", accent ? "text-white/80" : "text-zinc-500")}>{hint}</p>}
    </Card>
  );
}

function Expenses({ report, date }: { report: DailyReport; date: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [category, setCategory] = useState<ExpenseCategory>("fuel");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");

  const refresh = () => qc.invalidateQueries({ queryKey: ["report"] });
  const add = useMutation({
    mutationFn: () => api.post("/api/expenses", { spent_on: date, category, amount: Number(amount.replace(/\s/g, "")), note: note.trim() || null }),
    onSuccess: () => {
      setAmount("");
      setNote("");
      refresh();
    },
  });
  const remove = useMutation({ mutationFn: (id: number) => api.delete(`/api/expenses/${id}`), onSuccess: refresh });

  const value = Number(amount.replace(/\s/g, ""));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (value > 0) add.mutate();
  };

  return (
    <Card className="overflow-hidden">
      <h2 className="px-4 pt-4 pb-2 font-bold sm:px-5">{t("reports.expenses")}</h2>
      {report.expenses.length ? (
        <ul className="divide-y divide-zinc-100 dark:divide-ink-800">
          {report.expenses.map((e) => (
            <li key={e.id} className="flex items-center gap-3 px-4 py-3 text-sm sm:px-5">
              <Badge>{t(`reports.category.${e.category}`)}</Badge>
              <span className="min-w-0 flex-1 truncate text-zinc-500">{e.note ?? ""}</span>
              <span className="tabular font-semibold">{money(e.amount)}</span>
              <button
                type="button"
                aria-label={t("common.delete")}
                onClick={() => window.confirm(t("reports.confirmDelete")) && remove.mutate(e.id)}
                className="p-1 text-zinc-400 hover:text-red-600"
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-4 pb-3 text-sm text-zinc-500 sm:px-5">{t("reports.noExpenses")}</p>
      )}

      <form onSubmit={submit} className="grid gap-3 border-t border-zinc-100 bg-mist/60 p-4 sm:grid-cols-[10rem_1fr_1fr_auto] sm:items-end sm:px-5 dark:border-ink-800 dark:bg-ink-950/40">
        <Field label={t("reports.categoryLabel")}>
          <Select value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {t(`reports.category.${c}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("payroll.amount")}>
          <Input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d\s]/g, ""))} required />
        </Field>
        <Field label={t("payroll.note")}>
          <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
        </Field>
        <Button type="submit" loading={add.isPending} disabled={!(value > 0)}>
          <Plus className="size-4" /> {t("reports.addExpense")}
        </Button>
      </form>
    </Card>
  );
}
