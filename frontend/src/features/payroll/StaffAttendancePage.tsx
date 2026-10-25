/**
 * §14.6 Xodim davomati — kunlik belgilash, oylik xulosa, avans, maosh hisoblash.
 */

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { api } from "@/api/axios";
import { extractApiError } from "@/api/errors";
import SearchableSelect from "@/components/ui/SearchableSelect";

const STATUSES = [
  { value: "PRESENT", label: "Keldi", cls: "bg-green-100 text-green-700" },
  { value: "ABSENT", label: "Kelmadi", cls: "bg-red-100 text-red-700" },
  { value: "LEAVE", label: "Ta'til", cls: "bg-blue-100 text-blue-700" },
  { value: "SICK", label: "Kasal", cls: "bg-amber-100 text-amber-700" },
  { value: "REMOTE", label: "Masofadan", cls: "bg-purple-100 text-purple-700" },
];
const MONTHS = ["", "Yan", "Fev", "Mar", "Apr", "May", "Iyn", "Iyl", "Avg", "Sen", "Okt", "Noy", "Dek"];
const fmt = (n: number) => new Intl.NumberFormat("uz-UZ").format(Math.round(n));

function unwrap<T>(d: any): T[] {
  return Array.isArray(d) ? d : d?.results ?? [];
}

export default function StaffAttendancePage() {
  const qc = useQueryClient();
  const now = new Date();
  const [empId, setEmpId] = useState("");
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [form, setForm] = useState({ date: now.toISOString().slice(0, 10), status: "PRESENT", hours: "8" });

  const { data: employees = [] } = useQuery({
    queryKey: ["payroll-employees"],
    queryFn: () => api.get("/employees/?page_size=200").then((r) => unwrap<any>(r.data)),
  });

  const { data: summary } = useQuery({
    queryKey: ["staff-att-summary", empId, month, year],
    queryFn: () => api.get(`/payroll/staff-attendance/summary/?employee=${empId}&month=${month}&year=${year}`).then((r) => r.data),
    enabled: !!empId,
  });

  const { data: records } = useQuery({
    queryKey: ["staff-att", empId, month, year],
    queryFn: () => api.get(`/payroll/staff-attendance/?employee=${empId}&work_date__year=${year}&work_date__month=${month}`).then((r) => r.data),
    enabled: !!empId,
  });
  const rows = unwrap<any>(records);

  const mark = useMutation({
    mutationFn: () =>
      api.post("/payroll/staff-attendance/", {
        employee: Number(empId), work_date: form.date, status: form.status,
        hours_worked: form.status === "PRESENT" || form.status === "REMOTE" ? form.hours : "0",
      }),
    onSuccess: () => {
      toast.success("Belgilandi");
      qc.invalidateQueries({ queryKey: ["staff-att"] });
      qc.invalidateQueries({ queryKey: ["staff-att-summary"] });
    },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  const advance = useMutation({
    mutationFn: (amount: string) =>
      api.post("/payroll/advances/", {
        employee: Number(empId), amount, period_month: month, period_year: year,
        given_date: new Date().toISOString().slice(0, 10),
      }),
    onSuccess: () => { toast.success("Avans berildi"); qc.invalidateQueries({ queryKey: ["advances"] }); },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  const calc = useMutation({
    mutationFn: () => api.post("/payroll/calculate/", { employee: Number(empId), month, year }),
    onSuccess: (r) => toast.success(`Maosh hisoblandi: ${fmt(Number(r.data.final_amount))} so'm`),
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  const empName = employees.find((e: any) => String(e.id) === empId)?.user?.full_name
    ?? employees.find((e: any) => String(e.id) === empId)?.employee_name;

  return (
    <div className="p-4 md:p-6">
      <div className="mb-5">
        <h1 className="text-xl md:text-2xl font-bold text-gray-900">Xodim davomati</h1>
        <p className="text-gray-500 text-sm">Ishlangan kun/soat, avans va maosh hisoblash</p>
      </div>

      {/* Xodim + davr tanlash */}
      <div className="flex flex-wrap gap-3 mb-5">
        <div className="min-w-[220px]">
          <SearchableSelect
            value={empId}
            onChange={setEmpId}
            options={employees.map((e: any) => ({
              value: String(e.id),
              label: e.user?.full_name ?? e.employee_name ?? `#${e.id}`,
              sub: e.position,
            }))}
            placeholder="Xodim tanlang"
          />
        </div>
        <select value={month} onChange={(e) => setMonth(Number(e.target.value))} className="ds-input w-28">
          {MONTHS.slice(1).map((m, i) => <option key={i + 1} value={i + 1}>{m}</option>)}
        </select>
        <select value={year} onChange={(e) => setYear(Number(e.target.value))} className="ds-input w-24">
          {[2024, 2025, 2026].map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
      </div>

      {!empId ? (
        <div className="bg-white rounded-2xl border p-10 text-center text-gray-400">
          Xodim tanlang
        </div>
      ) : (
        <div className="space-y-4">
          {/* Xulosa */}
          {summary && (
            <div className="grid grid-cols-3 gap-3">
              <div className="kpi-card">
                <p className="text-xs text-gray-500">Ishlangan kun</p>
                <p className="text-lg font-bold text-gray-900">{summary.worked_days}</p>
              </div>
              <div className="kpi-card">
                <p className="text-xs text-gray-500">Ishlangan soat</p>
                <p className="text-lg font-bold text-gray-900">{summary.worked_hours}</p>
              </div>
              <div className="kpi-card flex flex-col justify-center">
                <button onClick={() => calc.mutate()} disabled={calc.isPending} className="btn-primary text-sm py-2">
                  {calc.isPending ? "..." : "Maosh hisoblash"}
                </button>
              </div>
            </div>
          )}

          {/* Belgilash + avans */}
          <div className="bg-white rounded-2xl border p-4">
            <p className="font-semibold text-gray-900 text-sm mb-3">Kun belgilash</p>
            <div className="flex flex-wrap gap-2 items-end">
              <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className="ds-input" />
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="ds-input">
                {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
              {(form.status === "PRESENT" || form.status === "REMOTE") && (
                <input type="number" value={form.hours} onChange={(e) => setForm({ ...form, hours: e.target.value })} placeholder="Soat" className="ds-input w-24" />
              )}
              <button onClick={() => mark.mutate()} disabled={mark.isPending} className="btn-primary">Belgilash</button>
              <button
                onClick={() => { const a = window.prompt("Avans summasi:"); if (a) advance.mutate(a); }}
                className="btn-secondary"
              >
                Avans berish
              </button>
            </div>
          </div>

          {/* Yozuvlar */}
          <div className="bg-white rounded-2xl border overflow-hidden">
            <p className="px-4 py-3 border-b font-semibold text-gray-900 text-sm">{empName} · {MONTHS[month]} {year}</p>
            {rows.length === 0 ? (
              <p className="p-6 text-center text-gray-400 text-sm">Davomat yozuvi yo'q</p>
            ) : (
              <div className="divide-y divide-gray-50">
                {rows.map((r: any) => {
                  const st = STATUSES.find((s) => s.value === r.status);
                  return (
                    <div key={r.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                      <span className="text-gray-700">{r.work_date}</span>
                      <div className="flex items-center gap-3">
                        {Number(r.hours_worked) > 0 && <span className="text-gray-500 text-xs">{r.hours_worked} soat</span>}
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${st?.cls ?? "bg-gray-100"}`}>
                          {r.status_display}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
