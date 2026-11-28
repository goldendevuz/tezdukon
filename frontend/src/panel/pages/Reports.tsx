import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { money } from "../../shared/format";
import type { DailyReport, ExpenseCategory } from "../../shared/types";
import { Badge, Button, Card, Field, Input, Select, Spinner } from "../../shared/ui";
import { useMe } from "../App";
import { dateLabel, shiftDay, todayIn } from "../hr";
import { api } from "../session";
import { IconButton, PageHeader, StatTile } from "../components/kit";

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

  return (
    <div className="space-y-5">
      <PageHeader title={t("reports.title")} subtitle={dateLabel(date)}>
        <IconButton aria-label={t("common.prev")} onClick={() => setDate(shiftDay(date, -1))}>
          <ChevronLeft className="size-4" />
        </IconButton>
        <div className="w-44">
          <Input type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </div>
        <IconButton aria-label={t("common.next")} disabled={date >= today} onClick={() => setDate(shiftDay(date, 1))}>
          <ChevronRight className="size-4" />
        </IconButton>
        {date !== today && (
          <Button size="sm" variant="secondary" onClick={() => setDate(today)}>
            {t("reports.today")}
          </Button>
        )}
      </PageHeader>

      {!r ? (
        <Spinner />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatTile accent="lilac" label={t("reports.ordersCreated")} value={r.orders_created} hint={r.orders_cancelled ? t("reports.cancelled", { n: r.orders_cancelled }) : undefined} />
            <StatTile accent="mint" label={t("reports.delivered")} value={r.delivered} hint={`${t("reports.revenue")}: ${money(r.revenue_delivered)}`} />
            <StatTile accent="sun" label={t("reports.cash")} value={money(r.cash_collected)} />
            <StatTile accent="aqua" label={t("reports.card")} value={money(r.card_collected)} />
            <StatTile accent={r.unpaid_delivered > 0 ? "coral" : undefined} label={t("reports.unpaid")} value={money(r.unpaid_delivered)} />
            <StatTile label={t("reports.expenses")} value={money(r.expenses_total)} />
            <StatTile hero label={t("reports.netCash")} value={money(r.net_cash)} hint={t("reports.netHint")} className="col-span-2" />
          </div>
          <p className="text-sm text-zinc-500">{t("reports.present", { n: r.present, total: r.staff_total })}</p>

          {r.couriers.length > 0 && (
            <Card className="overflow-hidden">
              <h2 className="px-4 pt-4 pb-2 font-bold sm:px-5">{t("reports.couriers")}</h2>
              <ul className="rows">
                {r.couriers.map((c) => (
                  <li key={c.user_id ?? "none"} className="flex items-center gap-3 px-4 py-3 text-sm sm:px-5">
                    <span className="min-w-0 flex-1 truncate font-bold">{c.name ?? "—"}</span>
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
  const remove = useMutation({ mutationFn: (id: string) => api.delete(`/api/expenses/${id}`), onSuccess: refresh });

  const value = Number(amount.replace(/\s/g, ""));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (value > 0) add.mutate();
  };

  return (
    <Card className="overflow-hidden">
      <h2 className="px-4 pt-4 pb-2 font-bold sm:px-5">{t("reports.expenses")}</h2>
      {report.expenses.length ? (
        <ul className="rows">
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

      <form onSubmit={submit} className="grid gap-3 rule-t bg-mist/60 p-4 sm:grid-cols-[10rem_1fr_1fr_auto] sm:items-end sm:px-5 dark:bg-ink-950/40">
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
