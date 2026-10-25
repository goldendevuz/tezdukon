import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { Banknote, ChevronDown, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { dateTime, money } from "../../shared/format";
import type { Payroll as PayrollData, PayrollEntry, PayrollKind, PayrollRow } from "../../shared/types";
import { Badge, Button, Card, Empty, Field, Input, Spinner } from "../../shared/ui";
import { useMe } from "../App";
import { MonthNav } from "../components/MonthNav";
import { monthOf, todayIn } from "../hr";
import { api } from "../session";

const KINDS: PayrollKind[] = ["bonus", "penalty", "advance", "payout"];

export function Payroll() {
  const { t } = useTranslation();
  const { user, tenant } = useMe();
  const isAdmin = user.roles.includes("owner") || user.roles.includes("admin");
  const nowMonth = monthOf(todayIn(tenant.timezone));
  const [month, setMonth] = useState(nowMonth);

  const all = useQuery({
    queryKey: ["payroll", "all", month],
    queryFn: () => api.get<PayrollData>(`/api/payroll?month=${month}`),
    enabled: isAdmin,
  });
  const mine = useQuery({
    queryKey: ["payroll", "me", month],
    queryFn: () => api.get<PayrollRow>(`/api/payroll/me?month=${month}`),
    enabled: !isAdmin,
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">{isAdmin ? t("payroll.title") : t("payroll.myTitle")}</h1>
        <MonthNav value={month} onChange={setMonth} max={nowMonth} />
      </div>

      {isAdmin ? (
        all.isLoading || !all.data ? (
          <Spinner />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Card className="p-4">
                <p className="text-xs font-semibold text-zinc-500">{t("payroll.totalEarned")}</p>
                <p className="tabular mt-1 text-lg font-bold sm:text-2xl">{money(all.data.total_earned)}</p>
              </Card>
              <Card className="bg-brand-gradient p-4 text-white ring-0">
                <p className="text-xs font-semibold text-white/80">{t("payroll.totalDue")}</p>
                <p className="tabular mt-1 text-lg font-bold sm:text-2xl">{money(all.data.total_due)}</p>
              </Card>
            </div>
            <p className="text-xs text-zinc-500">{t("payroll.normHint")}</p>
            {all.data.rows.length ? (
              <div className="grid gap-3 lg:grid-cols-2">
                {all.data.rows.map((row) => (
                  <PayrollCard key={row.user_id} row={row} month={month} norm={all.data.work_days_per_month} manage />
                ))}
              </div>
            ) : (
              <Card>
                <Empty icon={<Banknote className="size-10" />} title={t("payroll.noStaff")} />
              </Card>
            )}
          </>
        )
      ) : mine.isLoading || !mine.data ? (
        <Spinner />
      ) : (
        <PayrollCard row={mine.data} month={month} norm={tenant.work_days_per_month} />
      )}
    </div>
  );
}

function PayrollCard({ row, month, norm, manage = false }: { row: PayrollRow; month: string; norm: number; manage?: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const t0 = row.terms;

  const lines: { label: string; value: string; tone?: "plus" | "minus" }[] = [
    { label: `${t("payroll.base")} · ${t("payroll.days", { days: row.days_worked, norm })}`, value: money(row.base_earned) },
    { label: `${t("payroll.kpi")} · ${t("payroll.deliveries", { n: row.deliveries })}`, value: money(row.kpi) },
    ...(row.bonus ? [{ label: t("payroll.bonus"), value: `+ ${money(row.bonus)}`, tone: "plus" as const }] : []),
    ...(row.penalty ? [{ label: t("payroll.penalty"), value: `− ${money(row.penalty)}`, tone: "minus" as const }] : []),
  ];

  return (
    <Card className="overflow-hidden">
      <div className="flex items-start gap-3 p-4 sm:p-5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-bold">{row.full_name}</h2>
            {!row.is_active && <Badge>—</Badge>}
          </div>
          <div className="mt-1 flex flex-wrap gap-1">
            {row.roles.map((r) => (
              <Badge key={r} tone="brand">
                {t(`staff.role.${r}`)}
              </Badge>
            ))}
          </div>
        </div>
        <div className="text-right">
          <p className="text-xs font-semibold text-zinc-500">{t("payroll.due")}</p>
          <p className={clsx("tabular text-xl font-bold", row.due > 0 ? "text-brand-600 dark:text-brand-300" : row.due < 0 ? "text-red-600" : "text-emerald-600")}>{money(row.due)}</p>
        </div>
      </div>

      <dl className="space-y-1.5 border-t border-zinc-100 px-4 py-3 text-sm sm:px-5 dark:border-ink-800">
        {lines.map((l) => (
          <div key={l.label} className="flex justify-between gap-3">
            <dt className="text-zinc-600 dark:text-zinc-400">{l.label}</dt>
            <dd className={clsx("tabular font-semibold", l.tone === "plus" && "text-emerald-600", l.tone === "minus" && "text-red-600")}>{l.value}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-3 border-t border-dashed border-zinc-200 pt-1.5 dark:border-ink-700">
          <dt className="font-semibold">{t("payroll.total")}</dt>
          <dd className="tabular font-bold">{money(row.total_earned)}</dd>
        </div>
        {(row.advance > 0 || row.payout > 0) && (
          <>
            {row.advance > 0 && (
              <div className="flex justify-between gap-3 text-zinc-600 dark:text-zinc-400">
                <dt>{t("payroll.advance")}</dt>
                <dd className="tabular font-semibold">− {money(row.advance)}</dd>
              </div>
            )}
            {row.payout > 0 && (
              <div className="flex justify-between gap-3 text-zinc-600 dark:text-zinc-400">
                <dt>{t("payroll.payout")}</dt>
                <dd className="tabular font-semibold">− {money(row.payout)}</dd>
              </div>
            )}
          </>
        )}
      </dl>

      <div className="space-y-0.5 border-t border-zinc-100 px-4 py-2.5 text-xs text-zinc-500 sm:px-5 dark:border-ink-800">
        <p>
          {t("payroll.termsLine", { base: money(t0.base_salary), bonus: money(t0.per_delivery_bonus), percent: Number(t0.revenue_percent) })}
        </p>
        <p>
          {t("payroll.revenue", { sum: money(row.delivered_revenue) })} · {t("payroll.hours", { h: row.hours_worked })}
        </p>
      </div>

      {manage && (
        <>
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            className="flex w-full items-center justify-between border-t border-zinc-100 px-4 py-2.5 text-sm font-semibold text-brand-700 hover:bg-zinc-50 sm:px-5 dark:border-ink-800 dark:text-brand-300 dark:hover:bg-ink-800/50"
          >
            {t("payroll.details")}
            <ChevronDown className={clsx("size-4 transition", open && "rotate-180")} />
          </button>
          {open && <Entries row={row} month={month} />}
        </>
      )}
    </Card>
  );
}

function Entries({ row, month }: { row: PayrollRow; month: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [kind, setKind] = useState<PayrollKind>("bonus");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");

  const entries = useQuery({
    queryKey: ["payroll", "entries", month, row.user_id],
    queryFn: () => api.get<PayrollEntry[]>(`/api/payroll/entries?month=${month}&user_id=${row.user_id}`),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["payroll"] });

  const add = useMutation({
    mutationFn: (body: { kind: PayrollKind; amount: number; note?: string }) => api.post("/api/payroll/entries", { user_id: row.user_id, month, ...body }),
    onSuccess: () => {
      setAmount("");
      setNote("");
      refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.delete(`/api/payroll/entries/${id}`),
    onSuccess: refresh,
  });

  const value = Number(amount.replace(/\s/g, ""));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (value > 0) add.mutate({ kind, amount: value, note: note.trim() || undefined });
  };

  return (
    <div className="space-y-4 border-t border-zinc-100 bg-mist/60 px-4 py-4 sm:px-5 dark:border-ink-800 dark:bg-ink-950/40">
      {entries.data?.length ? (
        <ul className="space-y-2">
          {entries.data.map((e) => (
            <li key={e.id} className="flex items-center gap-3 text-sm">
              <Badge tone={e.kind === "bonus" ? "green" : e.kind === "penalty" ? "red" : "amber"}>{t(`payroll.kind.${e.kind}`)}</Badge>
              <span className="min-w-0 flex-1 truncate text-zinc-500">
                {e.note ?? ""} <span className="text-xs">· {dateTime(e.created_at)}</span>
              </span>
              <span className="tabular font-semibold">{money(e.amount)}</span>
              <button
                type="button"
                aria-label={t("common.delete")}
                onClick={() => window.confirm(t("payroll.confirmDelete")) && remove.mutate(e.id)}
                className="p-1 text-zinc-400 hover:text-red-600"
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-zinc-500">{t("payroll.noEntries")}</p>
      )}

      <form onSubmit={submit} className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {KINDS.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              className={clsx("rounded-full px-3 py-1.5 text-xs font-semibold transition", kind === k ? "bg-brand-500 text-white" : "bg-white text-zinc-600 ring-1 ring-zinc-200 dark:bg-ink-800 dark:text-zinc-300 dark:ring-ink-700")}
            >
              {t(`payroll.kind.${k}`)}
            </button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("payroll.amount")}>
            <Input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d\s]/g, ""))} required />
          </Field>
          <Field label={t("payroll.note")}>
            <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
          </Field>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm" loading={add.isPending} disabled={!(value > 0)}>
            <Plus className="size-4" /> {t("payroll.addEntry")}
          </Button>
          {row.due > 0 && (
            <Button type="button" size="sm" variant="secondary" loading={add.isPending} onClick={() => add.mutate({ kind: "payout", amount: row.due, note: undefined })}>
              <Banknote className="size-4" /> {t("payroll.payFull")} · {money(row.due)}
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}
