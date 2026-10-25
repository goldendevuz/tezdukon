import { useState } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { Table2, BarChart3 } from "lucide-react";
import { DataTable, type Column } from "@/components/ui";
import { fmt, fmtM, type Ctx, type BranchStat } from "../shared";
import { cn } from "@/lib/cmd";

type Row = BranchStat & { margin: number; per_child: number };

export default function DataView({ branches, isLoading }: Ctx) {
  const [mode, setMode] = useState<"table" | "chart">("table");
  const rows: Row[] = branches.map((b) => ({ ...b, margin: b.total_income > 0 ? Math.round((b.net_profit / b.total_income) * 100) : 0, per_child: b.active_students > 0 ? b.total_income / b.active_students : 0 }));

  const totals = rows.reduce((a, b) => ({ income: a.income + b.total_income, expense: a.expense + b.total_expense, net: a.net + b.net_profit, students: a.students + b.active_students, debt: a.debt + b.total_debt }), { income: 0, expense: 0, net: 0, students: 0, debt: 0 });

  const columns: Column<Row>[] = [
    { key: "name", header: "Filial", alwaysVisible: true, sortValue: (b) => b.name.toLowerCase(), exportValue: (b) => b.name, footer: (r) => `Jami · ${r.length} ta`, cell: (b) => <span className="font-medium text-gray-900">{b.name}</span> },
    { key: "income", header: "Tushum", align: "right", sortValue: (b) => b.total_income, exportValue: (b) => Math.round(b.total_income), footer: (r) => <span className="text-green-700">{fmtM(r.reduce((s, x) => s + x.total_income, 0))}</span>, cell: (b) => <span className="text-green-700">{fmtM(b.total_income)}</span> },
    { key: "expense", header: "Xarajat", align: "right", sortValue: (b) => b.total_expense, exportValue: (b) => Math.round(b.total_expense), footer: (r) => fmtM(r.reduce((s, x) => s + x.total_expense, 0)), cell: (b) => fmtM(b.total_expense) },
    { key: "net", header: "Sof foyda", align: "right", sortValue: (b) => b.net_profit, exportValue: (b) => Math.round(b.net_profit), footer: (r) => { const t = r.reduce((s, x) => s + x.net_profit, 0); return <span className={t >= 0 ? "text-emerald-700" : "text-rose-600"}>{fmtM(t)}</span>; }, cell: (b) => <span className={b.net_profit >= 0 ? "text-emerald-700 font-medium" : "text-rose-600 font-medium"}>{fmtM(b.net_profit)}</span> },
    { key: "margin", header: "Marj", align: "center", sortValue: (b) => b.margin, exportValue: (b) => `${b.margin}%`, cell: (b) => <span className={b.margin >= 0 ? "text-gray-700" : "text-rose-600"}>{b.margin}%</span> },
    { key: "students", header: "Bola", align: "center", sortValue: (b) => b.active_students, exportValue: (b) => b.active_students, footer: (r) => r.reduce((s, x) => s + x.active_students, 0), cell: (b) => b.active_students },
    { key: "groups", header: "Guruh", align: "center", defaultHidden: true, sortValue: (b) => b.active_groups, exportValue: (b) => b.active_groups, footer: (r) => r.reduce((s, x) => s + x.active_groups, 0), cell: (b) => b.active_groups },
    { key: "per_child", header: "Har bola", align: "right", defaultHidden: true, sortValue: (b) => b.per_child, exportValue: (b) => Math.round(b.per_child), cell: (b) => b.active_students ? fmtM(b.per_child) : "—" },
    { key: "debt", header: "Qarz", align: "right", sortValue: (b) => b.total_debt, exportValue: (b) => Math.round(b.total_debt), footer: (r) => { const t = r.reduce((s, x) => s + x.total_debt, 0); return <span className={t > 0 ? "text-rose-600" : "text-gray-400"}>{fmtM(t)}</span>; }, cell: (b) => <span className={b.total_debt > 0 ? "text-rose-600" : "text-gray-400"}>{fmtM(b.total_debt)}</span> },
  ];

  const chartData = rows.map((b) => ({ name: b.name.replace(" filiali", ""), Tushum: Math.round(b.total_income), Xarajat: Math.round(b.total_expense), Foyda: Math.round(b.net_profit) }));

  return (
    <div className="px-4 md:px-6 pb-8">
      {/* Summary strip */}
      <div data-tour="dt-summary" className="grid grid-cols-2 md:grid-cols-5 gap-px bg-gray-200 border border-gray-200 rounded-xl overflow-hidden mb-3">
        {[
          { l: "Filiallar", v: `${rows.length}` },
          { l: "Jami tushum", v: fmtM(totals.income) },
          { l: "Jami xarajat", v: fmtM(totals.expense) },
          { l: "Sof foyda", v: fmtM(totals.net), neg: totals.net < 0 },
          { l: "Jami qarz", v: fmtM(totals.debt), neg: totals.debt > 0 },
        ].map((s) => (
          <div key={s.l} className="bg-white p-3"><p className="text-[11px] text-gray-400">{s.l}</p><p className={cn("text-base font-bold tabular-nums mt-0.5", s.neg ? "text-rose-600" : "text-gray-900")}>{s.v}</p></div>
        ))}
      </div>

      {mode === "chart" ? (
        <div data-tour="dt-content" className="bg-white border border-gray-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3"><h3 className="text-sm font-semibold text-gray-900">Moliyaviy taqqoslama</h3><ViewToggle mode={mode} setMode={setMode} /></div>
          {chartData.length === 0 ? <div className="h-64 flex items-center justify-center text-sm text-gray-400">Ma'lumot yo'q</div> : (
            <ResponsiveContainer width="100%" height={320}>
              <BarChart data={chartData} barCategoryGap="30%"><CartesianGrid strokeDasharray="3 3" stroke="#eee" vertical={false} /><XAxis dataKey="name" tick={{ fontSize: 12, fill: "#9ca3af" }} axisLine={false} tickLine={false} /><YAxis tickFormatter={(v) => fmtM(v)} tick={{ fontSize: 11, fill: "#9ca3af" }} axisLine={false} tickLine={false} width={48} /><Tooltip formatter={(v: number) => `${fmt(v)} so'm`} contentStyle={{ borderRadius: 10, border: "1px solid #eee", fontSize: 12 }} /><Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} /><Bar dataKey="Tushum" fill="#6d5cf0" radius={[4, 4, 0, 0]} /><Bar dataKey="Xarajat" fill="#f18b7f" radius={[4, 4, 0, 0]} /><Bar dataKey="Foyda" fill="#4bbd8a" radius={[4, 4, 0, 0]} /></BarChart>
            </ResponsiveContainer>
          )}
        </div>
      ) : (
        <DataTable<Row>
          rows={rows} columns={columns} getId={(b) => b.id} storageKey="owner-branches" loading={isLoading} exportName="filiallar-tahlil"
          emptyState={<div className="text-center py-12 text-gray-400 text-sm">Filial ma'lumoti yo'q</div>}
          toolbarRight={<ViewToggle mode={mode} setMode={setMode} />}
        />
      )}
    </div>
  );
}

function ViewToggle({ mode, setMode }: { mode: "table" | "chart"; setMode: (m: "table" | "chart") => void }) {
  return (
    <div className="inline-flex rounded-lg border border-gray-200 bg-white p-0.5">
      <button onClick={() => setMode("table")} className={cn("inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md text-xs font-medium", mode === "table" ? "bg-primary-50 text-primary-700" : "text-gray-500 hover:text-gray-800")}><Table2 className="w-4 h-4" /> Jadval</button>
      <button onClick={() => setMode("chart")} className={cn("inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md text-xs font-medium", mode === "chart" ? "bg-primary-50 text-primary-700" : "text-gray-500 hover:text-gray-800")}><BarChart3 className="w-4 h-4" /> Chart</button>
    </div>
  );
}
