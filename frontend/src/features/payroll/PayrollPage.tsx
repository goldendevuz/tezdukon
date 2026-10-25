import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { api } from "@/api/axios";
import { extractApiError } from "@/api/errors";
import { useAuthStore } from "@/store/authStore";

interface Salary {
  id: number;
  employee: number;
  employee_name: string;
  branch: number | null;
  branch_name: string | null;
  period_month: number;
  period_year: number;
  base_amount: number;
  lesson_bonus: number;
  kpi_bonus: number;
  other_bonus: number;
  penalty: number;
  advance_deduction: number;
  tax_amount: number;
  final_amount: number;
  status: string;
  status_display: string;
  comment: string;
  paid_at: string | null;
  created_at: string;
}

const HR_ROLES = ["OWNER", "SUPER_ADMIN", "BRANCH_ADMIN", "HR_MANAGER"];

const MONTHS = ["", "Yanvar", "Fevral", "Mart", "Aprel", "May", "Iyun",
  "Iyul", "Avgust", "Sentabr", "Oktabr", "Noyabr", "Dekabr"];

const STATUS_CONFIG: Record<string, { color: string; label: string }> = {
  DRAFT:      { color: "bg-gray-100 text-gray-600",    label: "Qoralama" },
  CALCULATED: { color: "bg-blue-100 text-blue-700",    label: "Hisoblangan" },
  APPROVED:   { color: "bg-purple-100 text-purple-700", label: "Tasdiqlangan" },
  PAID:       { color: "bg-green-100 text-green-700",   label: "To'langan" },
  CANCELED:   { color: "bg-red-100 text-red-700",       label: "Bekor" },
};

const fmt = (n: number) => new Intl.NumberFormat("uz-UZ").format(Math.round(n));

export default function PayrollPage() {
  const now = new Date();
  const qc = useQueryClient();
  const { user } = useAuthStore();
  const canManage = !!user && HR_ROLES.includes(user.role);
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selected, setSelected] = useState<Salary | null>(null);

  const action = useMutation({
    mutationFn: ({ id, verb }: { id: number; verb: "approve" | "pay" }) =>
      api.post(`/payroll/${id}/${verb}/`),
    onSuccess: (r, vars) => {
      toast.success(vars.verb === "approve" ? "Tasdiqlandi" : "To'landi");
      setSelected(r.data);
      qc.invalidateQueries({ queryKey: ["payroll"] });
    },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  const params = new URLSearchParams({
    period_month: String(month),
    period_year: String(year),
    ...(search && { search }),
    ...(statusFilter && { status: statusFilter }),
  });

  const { data = [], isLoading } = useQuery<Salary[]>({
    queryKey: ["payroll", month, year, search, statusFilter],
    queryFn: () => api.get(`/payroll/?${params}`).then((r) => r.data.results ?? r.data),
  });

  const totalFinal = data.reduce((s, r) => s + Number(r.final_amount), 0);
  const totalBase  = data.reduce((s, r) => s + Number(r.base_amount), 0);
  const totalBonus = data.reduce((s, r) => s + Number(r.lesson_bonus) + Number(r.kpi_bonus) + Number(r.other_bonus), 0);
  const totalPenalty = data.reduce((s, r) => s + Number(r.penalty), 0);
  const paidCount = data.filter((r) => r.status === "PAID").length;

  return (
    <div className="p-4 md:p-6">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Maosh hisob-kitobi</h1>
        <p className="text-gray-500 text-sm mt-0.5">
          {MONTHS[month]} {year} — {data.length} ta xodim
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
        {[
          { label: "Jami maosh", value: `${fmt(totalFinal)} so'm`, color: "text-blue-700", bg: "bg-blue-50" },
          { label: "Asosiy", value: `${fmt(totalBase)} so'm`, color: "text-gray-700", bg: "bg-gray-50" },
          { label: "Bonus", value: `+${fmt(totalBonus)} so'm`, color: "text-green-700", bg: "bg-green-50" },
          { label: "Jarima", value: `-${fmt(totalPenalty)} so'm`, color: "text-red-600", bg: "bg-red-50" },
          { label: "To'langan", value: `${paidCount} / ${data.length}`, color: "text-purple-700", bg: "bg-purple-50" },
        ].map((s) => (
          <div key={s.label} className={`${s.bg} rounded-xl p-4`}>
            <p className="text-xs text-gray-500 mb-1">{s.label}</p>
            <p className={`text-lg font-bold ${s.color}`}>{s.value}</p>
          </div>
        ))}
      </div>

      {/* Period selector + Filters */}
      <div className="flex flex-wrap gap-3 mb-4">
        <select value={month} onChange={(e) => setMonth(Number(e.target.value))}
          className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
          {MONTHS.slice(1).map((m, i) => <option key={i + 1} value={i + 1}>{m}</option>)}
        </select>
        <select value={year} onChange={(e) => setYear(Number(e.target.value))}
          className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
          {[2024, 2025, 2026].map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
        <input data-search type="text" placeholder="Xodim ismi..." value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="border border-gray-300 rounded-lg px-4 py-2 text-sm w-48 focus:outline-none focus:ring-2 focus:ring-blue-500" />
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}
          className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
          <option value="">Barcha holatlar</option>
          {Object.entries(STATUS_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border overflow-x-auto">
        <table className="w-full text-sm min-w-[680px]">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="text-left px-4 py-3 text-gray-600 font-medium">Xodim</th>
              <th className="text-left px-4 py-3 text-gray-600 font-medium">Filial</th>
              <th className="text-right px-4 py-3 text-gray-600 font-medium">Asosiy</th>
              <th className="text-right px-4 py-3 text-gray-600 font-medium">Bonus</th>
              <th className="text-right px-4 py-3 text-gray-600 font-medium">Jarima</th>
              <th className="text-right px-4 py-3 text-gray-600 font-medium font-bold">Jami</th>
              <th className="text-left px-4 py-3 text-gray-600 font-medium">Holat</th>
              <th className="text-left px-4 py-3 text-gray-600 font-medium">To'langan</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && [...Array(5)].map((_, i) => (
              <tr key={i} className="border-b animate-pulse">
                {[...Array(8)].map((_, j) => (
                  <td key={j} className="px-4 py-3">
                    <div className="h-4 bg-gray-100 rounded w-full" />
                  </td>
                ))}
              </tr>
            ))}
            {!isLoading && data.length === 0 && (
              <tr>
                <td colSpan={8} className="text-center py-12 text-gray-400">
                  <p className="text-lg mb-1">📋</p>
                  <p>Bu davr uchun maosh ma'lumoti topilmadi</p>
                </td>
              </tr>
            )}
            {data.map((s) => {
              const totalB = Number(s.lesson_bonus) + Number(s.kpi_bonus) + Number(s.other_bonus);
              const cfg = STATUS_CONFIG[s.status] ?? { color: "bg-gray-100 text-gray-500", label: s.status };
              return (
                <tr key={s.id}
                  className="border-b hover:bg-gray-50 cursor-pointer"
                  onClick={() => setSelected(selected?.id === s.id ? null : s)}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-gray-900">{s.employee_name}</p>
                  </td>
                  <td className="px-4 py-3 text-gray-500 text-xs">{s.branch_name ?? "—"}</td>
                  <td className="px-4 py-3 text-right text-gray-700">{fmt(Number(s.base_amount))}</td>
                  <td className="px-4 py-3 text-right text-green-600">
                    {totalB > 0 ? `+${fmt(totalB)}` : "—"}
                  </td>
                  <td className="px-4 py-3 text-right text-red-500">
                    {Number(s.penalty) > 0 ? `-${fmt(Number(s.penalty))}` : "—"}
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-gray-900">
                    {fmt(Number(s.final_amount))} so'm
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-1 rounded text-xs font-medium ${cfg.color}`}>
                      {cfg.label}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-500 text-xs">
                    {s.paid_at ? new Date(s.paid_at).toLocaleDateString("uz-UZ") : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
          {data.length > 0 && (
            <tfoot className="bg-gray-50 border-t-2 border-gray-300">
              <tr>
                <td colSpan={2} className="px-4 py-3 font-semibold text-gray-700">Jami ({data.length} ta xodim)</td>
                <td className="px-4 py-3 text-right font-semibold text-gray-700">{fmt(totalBase)}</td>
                <td className="px-4 py-3 text-right font-semibold text-green-600">+{fmt(totalBonus)}</td>
                <td className="px-4 py-3 text-right font-semibold text-red-500">-{fmt(totalPenalty)}</td>
                <td className="px-4 py-3 text-right font-bold text-blue-700">{fmt(totalFinal)} so'm</td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Detail panel */}
      {selected && (
        <div className="fixed inset-y-0 right-0 w-80 bg-white shadow-2xl border-l z-50 flex flex-col">
          <div className="flex items-center justify-between px-5 py-4 border-b">
            <h3 className="font-semibold text-gray-900">Maosh tafsiloti</h3>
            <button onClick={() => setSelected(null)} className="text-gray-400 hover:text-gray-600">✕</button>
          </div>
          <div className="p-5 flex-1 overflow-y-auto space-y-4">
            <div>
              <p className="text-xs text-gray-500 mb-1">Xodim</p>
              <p className="font-semibold text-gray-900">{selected.employee_name}</p>
              <p className="text-sm text-gray-500">{selected.branch_name ?? "Filial belgilanmagan"}</p>
            </div>
            <div>
              <p className="text-xs text-gray-500 mb-1">Davr</p>
              <p className="font-medium">{MONTHS[selected.period_month]} {selected.period_year}</p>
            </div>
            <hr />
            {[
              { label: "Asosiy maosh", value: selected.base_amount, color: "text-gray-900" },
              { label: "Dars bonusi", value: selected.lesson_bonus, color: "text-green-600" },
              { label: "KPI bonusi", value: selected.kpi_bonus, color: "text-green-600" },
              { label: "Boshqa bonus", value: selected.other_bonus, color: "text-green-600" },
              { label: "Jarima", value: -selected.penalty, color: "text-red-500" },
              { label: "Soliq", value: -selected.tax_amount, color: "text-red-500" },
              { label: "Avans ushlanmasi", value: -selected.advance_deduction, color: "text-red-500" },
            ].filter((x) => Number(x.value) !== 0).map(({ label, value, color }) => (
              <div key={label} className="flex justify-between text-sm">
                <span className="text-gray-600">{label}</span>
                <span className={`font-medium ${color}`}>
                  {Number(value) < 0 ? "−" : ""}{fmt(Math.abs(Number(value)))} so'm
                </span>
              </div>
            ))}
            <hr />
            <div className="flex justify-between">
              <span className="font-bold text-gray-900">Jami</span>
              <span className="font-bold text-blue-700 text-lg">{fmt(Number(selected.final_amount))} so'm</span>
            </div>
            <div>
              <p className="text-xs text-gray-500 mb-1">Holat</p>
              <span className={`px-3 py-1.5 rounded-full text-sm font-medium ${STATUS_CONFIG[selected.status]?.color}`}>
                {STATUS_CONFIG[selected.status]?.label}
              </span>
            </div>
            {selected.comment && (
              <div>
                <p className="text-xs text-gray-500 mb-1">Izoh</p>
                <p className="text-sm text-gray-700 bg-gray-50 rounded-lg p-3">{selected.comment}</p>
              </div>
            )}
            {selected.paid_at && (
              <div>
                <p className="text-xs text-gray-500 mb-1">To'langan sana</p>
                <p className="text-sm font-medium">{new Date(selected.paid_at).toLocaleDateString("uz-UZ")}</p>
              </div>
            )}
          </div>

          {/* §14.6 Amallar */}
          {canManage && (selected.status === "CALCULATED" || selected.status === "APPROVED") && (
            <div className="p-4 border-t">
              {selected.status === "CALCULATED" && (
                <button
                  onClick={() => action.mutate({ id: selected.id, verb: "approve" })}
                  disabled={action.isPending}
                  className="btn-primary w-full disabled:opacity-40"
                >
                  {action.isPending ? "..." : "Tasdiqlash"}
                </button>
              )}
              {selected.status === "APPROVED" && (
                <button
                  onClick={() => action.mutate({ id: selected.id, verb: "pay" })}
                  disabled={action.isPending}
                  className="btn-primary w-full disabled:opacity-40"
                >
                  {action.isPending ? "..." : "To'lash"}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
