import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { Trash2, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ApiError } from "../../shared/api";
import type { AttendanceRecord, User } from "../../shared/types";
import { Button, Card, Field, Input, Spinner } from "../../shared/ui";
import { useMe } from "../App";
import { CheckInCard } from "../components/CheckInCard";
import { MonthNav } from "../components/MonthNav";
import { dateLabel, dayKey, daysInMonth, hoursBetween, monthOf, timeIn, todayIn, weekdayIndex } from "../hr";
import { api } from "../session";

export function Attendance() {
  const { t } = useTranslation();
  const { user, tenant } = useMe();
  const isAdmin = user.roles.includes("owner") || user.roles.includes("admin");
  const nowMonth = monthOf(todayIn(tenant.timezone));
  const [month, setMonth] = useState(nowMonth);

  const records = useQuery({
    queryKey: ["attendance", "month", month],
    queryFn: () => api.get<AttendanceRecord[]>(`/api/attendance?month=${month}`),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">{t("attendance.title")}</h1>
        <MonthNav value={month} onChange={setMonth} max={nowMonth} />
      </div>
      <CheckInCard />
      {records.isLoading ? <Spinner /> : isAdmin ? <TeamGrid month={month} records={records.data ?? []} /> : <MyMonth records={records.data ?? []} />}
    </div>
  );
}

/** Oddiy xodim: o'z oyi ro'yxati */
function MyMonth({ records }: { records: AttendanceRecord[] }) {
  const { t } = useTranslation();
  const { tenant } = useMe();
  const hours = records.reduce((s, r) => s + (hoursBetween(r.check_in, r.check_out) ?? 0), 0);

  if (!records.length) {
    return (
      <Card>
        <p className="px-4 py-12 text-center text-sm text-zinc-500">{t("attendance.noRecords")}</p>
      </Card>
    );
  }
  return (
    <Card className="overflow-hidden">
      <p className="border-b border-zinc-100 px-4 py-3 text-sm font-semibold dark:border-ink-800">
        {t("attendance.total", { n: records.filter((r) => r.check_in).length, h: hours.toFixed(1) })}
      </p>
      <ul className="divide-y divide-zinc-100 dark:divide-ink-800">
        {records.map((r) => {
          const h = hoursBetween(r.check_in, r.check_out);
          return (
            <li key={r.id} className="flex items-center gap-3 px-4 py-3 text-sm">
              <span className="min-w-0 flex-1 font-medium">{dateLabel(r.work_date)}</span>
              <span className="tabular text-zinc-600 dark:text-zinc-300">
                {timeIn(r.check_in, tenant.timezone) || "—"} – {timeIn(r.check_out, tenant.timezone) || "—"}
              </span>
              <span className="tabular w-16 text-right text-zinc-500">{h === null ? "" : `${h.toFixed(1)} ${t("common.hours")}`}</span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** Administrator: xodimlar × kunlar jadvali */
function TeamGrid({ month, records }: { month: string; records: AttendanceRecord[] }) {
  const { t } = useTranslation();
  const { tenant } = useMe();
  const users = useQuery({ queryKey: ["users"], queryFn: () => api.get<User[]>("/api/users") });
  const [editing, setEditing] = useState<{ user: User; date: string; record: AttendanceRecord | null } | null>(null);

  const today = todayIn(tenant.timezone);
  const days = Array.from({ length: daysInMonth(month) }, (_, i) => i + 1);
  const byKey = useMemo(() => new Map(records.map((r) => [`${r.user_id}:${r.work_date}`, r])), [records]);
  const staff = (users.data ?? []).filter((u) => u.is_active || records.some((r) => r.user_id === u.id));

  return (
    <>
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-separate border-spacing-0 text-xs">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 min-w-36 border-b border-zinc-100 bg-white px-3 py-2 text-left font-semibold text-zinc-500 dark:border-ink-800 dark:bg-ink-900">
                  {t("attendance.staff")}
                </th>
                {days.map((d) => {
                  const key = dayKey(month, d);
                  const weekend = weekdayIndex(key) >= 5;
                  return (
                    <th key={d} className={clsx("border-b border-zinc-100 px-0.5 py-2 text-center font-semibold dark:border-ink-800", weekend ? "text-red-400" : "text-zinc-500", key === today && "text-brand-600")}>
                      {d}
                    </th>
                  );
                })}
                <th className="border-b border-zinc-100 px-3 py-2 text-right font-semibold text-zinc-500 dark:border-ink-800">{t("attendance.daysWorked")}</th>
              </tr>
            </thead>
            <tbody>
              {staff.map((u) => {
                const worked = records.filter((r) => r.user_id === u.id && r.check_in).length;
                return (
                  <tr key={u.id}>
                    <td className="sticky left-0 z-10 max-w-40 truncate border-b border-zinc-100 bg-white px-3 py-1.5 text-sm font-medium dark:border-ink-800 dark:bg-ink-900">{u.full_name}</td>
                    {days.map((d) => {
                      const key = dayKey(month, d);
                      const rec = byKey.get(`${u.id}:${key}`) ?? null;
                      const present = !!rec?.check_in;
                      const open = present && !rec?.check_out && key < today;
                      return (
                        <td key={d} className="border-b border-zinc-100 p-0.5 text-center dark:border-ink-800">
                          <button
                            type="button"
                            disabled={key > today}
                            onClick={() => setEditing({ user: u, date: key, record: rec })}
                            title={`${u.full_name} · ${dateLabel(key)}${rec ? ` · ${timeIn(rec.check_in, tenant.timezone)}–${timeIn(rec.check_out, tenant.timezone)}` : ""}`}
                            className={clsx(
                              "size-6 rounded-md transition disabled:cursor-default disabled:opacity-30",
                              present ? (open ? "bg-amber-400" : "bg-emerald-500") : "bg-zinc-100 hover:bg-zinc-200 dark:bg-ink-800 dark:hover:bg-ink-700",
                              key === today && "ring-2 ring-brand-500",
                            )}
                            aria-label={`${u.full_name} ${key}`}
                          />
                        </td>
                      );
                    })}
                    <td className="tabular border-b border-zinc-100 px-3 py-1.5 text-right text-sm font-bold dark:border-ink-800">{worked}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-zinc-100 px-4 py-3 text-xs text-zinc-500 dark:border-ink-800">
          <Legend color="bg-emerald-500" label={t("attendance.legendPresent")} />
          <Legend color="bg-amber-400" label={t("attendance.legendOpen")} />
          <Legend color="bg-zinc-200 dark:bg-ink-700" label={t("attendance.legendAbsent")} />
          <span className="ml-auto">{t("attendance.clickHint")}</span>
        </div>
      </Card>
      {editing && <EditDay {...editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={clsx("size-3 rounded", color)} /> {label}
    </span>
  );
}

function EditDay({ user, date, record, onClose }: { user: User; date: string; record: AttendanceRecord | null; onClose: () => void }) {
  const { t } = useTranslation();
  const { tenant } = useMe();
  const qc = useQueryClient();
  const [checkIn, setCheckIn] = useState(timeIn(record?.check_in ?? null, tenant.timezone));
  const [checkOut, setCheckOut] = useState(timeIn(record?.check_out ?? null, tenant.timezone));
  const [note, setNote] = useState(record?.note ?? "");
  const [error, setError] = useState<string | null>(null);

  const done = () => {
    ["attendance", "payroll"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    onClose();
  };
  const save = useMutation({
    mutationFn: () => api.put("/api/attendance", { user_id: user.id, work_date: date, check_in: checkIn || null, check_out: checkOut || null, note: note || null }),
    onSuccess: done,
    onError: (e) => setError(e instanceof ApiError && e.code === "check_out_before_check_in" ? t("attendance.errorOrder") : t("common.error")),
  });
  const remove = useMutation({
    mutationFn: () => api.delete(`/api/attendance/${record!.id}`),
    onSuccess: done,
  });

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true">
      <button type="button" aria-label={t("common.cancel")} className="absolute inset-0 bg-black/40" onClick={onClose} />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setError(null);
          save.mutate();
        }}
        className="relative w-full max-w-md space-y-4 rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl dark:bg-ink-900"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-bold">{t("attendance.editTitle")}</p>
            <p className="text-sm text-zinc-500">
              {user.full_name} · {dateLabel(date)}
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-zinc-500" aria-label={t("common.cancel")}>
            <X className="size-5" />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("attendance.in")}>
            <Input type="time" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} />
          </Field>
          <Field label={t("attendance.out")}>
            <Input type="time" value={checkOut} onChange={(e) => setCheckOut(e.target.value)} />
          </Field>
        </div>
        <Field label={t("attendance.note")}>
          <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
        </Field>
        {error && <p className="text-sm font-medium text-red-600">{error}</p>}
        <div className="flex gap-2">
          <Button type="submit" loading={save.isPending}>
            {t("common.save")}
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          {record && (
            <Button type="button" variant="danger" className="ml-auto" loading={remove.isPending} onClick={() => remove.mutate()}>
              <Trash2 className="size-4" /> {t("common.delete")}
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}
