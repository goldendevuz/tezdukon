/**
 * §20 Hisobotlar va analitika.
 * Katalogdan hisobot tanlanadi, parametrlar bilan ko'riladi, CSV eksport qilinadi.
 */

import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { api } from "@/api/axios";
import { extractApiError } from "@/api/errors";
import { useAuthStore } from "@/store/authStore";
import { useBranchStore } from "@/store/branchStore";

interface CatalogItem {
  type: string;
  label: string;
  group: string;
  params: string[];
}

interface ReportData {
  title: string;
  columns: string[];
  rows: Record<string, any>[];
  summary?: Record<string, any>;
}

const OWNER_ROLES = ["OWNER", "SUPER_ADMIN"];

function nowYM() {
  const d = new Date();
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

function isNumericCol(col: string) {
  return ["Summa", "Qarz", "Bolalar", "Soni", "Bandlik %", "Kechikkan kun", "Sig'im"].includes(col);
}

export default function ReportsPage() {
  const { user } = useAuthStore();
  const { activeBranch } = useBranchStore();
  const isOwner = !!user && OWNER_ROLES.includes(user.role);

  const [selected, setSelected] = useState<CatalogItem | null>(null);
  const [branchId, setBranchId] = useState(activeBranch);
  // Navbardagi filial almashsa — sinxronlash
  useEffect(() => { setBranchId(activeBranch); }, [activeBranch]);
  const { year, month } = nowYM();
  const [ym, setYm] = useState({ year, month });
  const [day, setDay] = useState(new Date().toISOString().slice(0, 10));

  const { data: catalog } = useQuery<{ reports: CatalogItem[] }>({
    queryKey: ["report-catalog"],
    queryFn: () => api.get("/reports/catalog/").then((r) => r.data),
  });

  const { data: branches = [] } = useQuery({
    queryKey: ["report-branches"],
    queryFn: () => api.get("/branches/?page_size=100").then((r) => r.data.results ?? r.data),
    enabled: isOwner,
  });

  function buildParams() {
    const p = new URLSearchParams();
    if (!selected) return p;
    p.set("type", selected.type);
    if (branchId) p.set("branch", branchId);
    if (selected.params.includes("year")) p.set("year", String(ym.year));
    if (selected.params.includes("month")) p.set("month", String(ym.month));
    if (selected.params.includes("day")) p.set("day", day);
    return p;
  }

  const { data: report, isLoading } = useQuery<ReportData>({
    queryKey: ["report-data", selected?.type, branchId, ym, day],
    queryFn: () => api.get(`/reports/data/?${buildParams()}`).then((r) => r.data),
    enabled: !!selected,
  });

  async function exportCsv() {
    if (!selected) return;
    try {
      const resp = await api.get(`/reports/export/?${buildParams()}`, { responseType: "blob" });
      const url = window.URL.createObjectURL(resp.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${selected.type}_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);
      toast.success("CSV yuklab olindi");
    } catch (e) {
      toast.error(extractApiError(e));
    }
  }

  const groups = [...new Set((catalog?.reports ?? []).map((r) => r.group))];

  return (
    <div className="p-4 md:p-6">
      <div className="mb-5">
        <h1 className="text-xl md:text-2xl font-bold text-gray-900">Hisobotlar</h1>
        <p className="text-gray-500 text-sm">Operatsion va moliyaviy hisobotlar · CSV eksport</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-5">
        {/* Katalog */}
        <div className="space-y-4">
          {groups.map((g) => (
            <div key={g} className="bg-white rounded-2xl border p-3">
              <p className="text-xs font-semibold text-gray-400 uppercase px-1 mb-1">{g}</p>
              {(catalog?.reports ?? []).filter((r) => r.group === g).map((r) => (
                <button
                  key={r.type}
                  onClick={() => setSelected(r)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-sm ${
                    selected?.type === r.type ? "bg-blue-50 text-blue-700 font-medium" : "text-gray-700 hover:bg-gray-50"
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          ))}
        </div>

        {/* Ko'rinish */}
        <div>
          {!selected ? (
            <div className="bg-white rounded-2xl border p-12 text-center text-gray-400">
              <p className="text-3xl mb-2">📊</p>
              <p>Hisobot tanlang</p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Parametrlar */}
              <div className="bg-white rounded-2xl border p-4 flex flex-wrap items-center gap-3">
                {isOwner && (
                  <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="ds-input max-w-[180px]">
                    <option value="">Barcha filiallar</option>
                    {branches.map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                )}
                {selected.params.includes("year") && (
                  <input type="number" value={ym.year} onChange={(e) => setYm({ ...ym, year: Number(e.target.value) })} className="ds-input w-24" />
                )}
                {selected.params.includes("month") && (
                  <select value={ym.month} onChange={(e) => setYm({ ...ym, month: Number(e.target.value) })} className="ds-input w-28">
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => <option key={m} value={m}>{m}-oy</option>)}
                  </select>
                )}
                {selected.params.includes("day") && (
                  <input type="date" value={day} onChange={(e) => setDay(e.target.value)} className="ds-input max-w-[160px]" />
                )}
                <button onClick={exportCsv} className="btn-secondary ml-auto">⬇ CSV eksport</button>
              </div>

              {/* Jadval */}
              {isLoading ? (
                <div className="h-64 bg-white rounded-2xl border animate-pulse" />
              ) : !report ? null : (
                <div className="bg-white rounded-2xl border overflow-hidden">
                  <div className="p-4 border-b flex items-center justify-between">
                    <h2 className="font-semibold text-gray-900">{report.title}</h2>
                    <span className="text-xs text-gray-400">{report.rows.length} qator</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="data-table w-full">
                      <thead>
                        <tr>{report.columns.map((c) => <th key={c} className={isNumericCol(c) ? "text-right" : "text-left"}>{c}</th>)}</tr>
                      </thead>
                      <tbody>
                        {report.rows.map((row, i) => (
                          <tr key={i}>
                            {report.columns.map((c) => (
                              <td key={c} className={isNumericCol(c) ? "text-right tabular-nums" : ""}>
                                {isNumericCol(c) && typeof row[c] === "number"
                                  ? new Intl.NumberFormat("uz-UZ").format(row[c])
                                  : String(row[c] ?? "")}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {report.summary && (
                    <div className="p-4 border-t bg-gray-50 flex flex-wrap gap-6">
                      {Object.entries(report.summary).map(([k, v]) => (
                        <div key={k}>
                          <span className="text-xs text-gray-500">{k}: </span>
                          <span className="font-semibold text-gray-900">
                            {typeof v === "number" ? new Intl.NumberFormat("uz-UZ").format(v) : String(v)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  {report.rows.length === 0 && (
                    <div className="p-8 text-center text-gray-400 text-sm">Ma'lumot yo'q</div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
