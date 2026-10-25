import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "@/api/axios";
import { useAuthStore } from "@/store/authStore";

interface AttendanceRecord {
  id: number;
  student: number;
  student_name?: string;
  group: number;
  group_name?: string;
  lesson_date: string;
  status: string;
  parent_notified: boolean;
  reason: string;
}

interface Branch { id: number; name: string }
interface Group  { id: number; name: string }

const STATUS_CONFIG: Record<string, { color: string; label: string; icon: string }> = {
  PRESENT:   { color: "bg-green-100 text-green-700",  label: "Keldi",      icon: "✓" },
  ABSENT:    { color: "bg-red-100 text-red-700",      label: "Kelmadi",    icon: "✗" },
  EXCUSED:   { color: "bg-yellow-100 text-yellow-700",label: "Sababli",    icon: "~" },
  UNEXCUSED: { color: "bg-rose-100 text-rose-700",    label: "Sababsiz",   icon: "!" },
  LATE:      { color: "bg-blue-100 text-blue-700",    label: "Kech keldi", icon: "⏱" },
};

function toISO(d: Date) {
  return d.toISOString().split("T")[0];
}

const MARK_ROLES = ["OWNER", "SUPER_ADMIN", "BRANCH_ADMIN", "ADMIN", "TEACHER", "ASSISTANT_TEACHER"];

export default function AttendancePage() {
  const { user } = useAuthStore();
  const today = new Date();
  const [dateFrom, setDateFrom] = useState(toISO(today));
  const [dateTo, setDateTo] = useState(toISO(today));
  const [statusFilter, setStatusFilter] = useState("");
  const [groupFilter, setGroupFilter] = useState("");
  const [branchFilter, setBranchFilter] = useState("");

  function setQuick(label: string) {
    const now = new Date();
    if (label === "bugun") {
      setDateFrom(toISO(now)); setDateTo(toISO(now));
    } else if (label === "kecha") {
      const y = new Date(now); y.setDate(y.getDate() - 1);
      setDateFrom(toISO(y)); setDateTo(toISO(y));
    } else if (label === "hafta") {
      const mon = new Date(now);
      mon.setDate(mon.getDate() - mon.getDay() + (mon.getDay() === 0 ? -6 : 1));
      setDateFrom(toISO(mon)); setDateTo(toISO(now));
    } else if (label === "oy") {
      const first = new Date(now.getFullYear(), now.getMonth(), 1);
      setDateFrom(toISO(first)); setDateTo(toISO(now));
    }
  }

  const params = new URLSearchParams({
    date_from: dateFrom,
    date_to: dateTo,
    page_size: "100",
    ...(statusFilter && { status: statusFilter }),
    ...(groupFilter && { group: groupFilter }),
    ...(branchFilter && { branch: branchFilter }),
  });

  const { data, isLoading } = useQuery({
    queryKey: ["attendance", dateFrom, dateTo, statusFilter, groupFilter, branchFilter],
    queryFn: () => api.get(`/attendance/?${params}`).then((r) => r.data),
    staleTime: 30_000,
  });

  const { data: branches = [] } = useQuery<Branch[]>({
    queryKey: ["branches-list"],
    queryFn: () => api.get("/branches/?page_size=100").then((r) => r.data.results ?? r.data),
  });

  const { data: groups = [] } = useQuery<Group[]>({
    queryKey: ["groups-list"],
    queryFn: () => api.get("/groups/?page_size=100").then((r) => r.data.results ?? r.data),
  });

  const records: AttendanceRecord[] = data?.results ?? data ?? [];

  const present = records.filter((r) => r.status === "PRESENT" || r.status === "LATE").length;
  const absent  = records.filter((r) => r.status === "ABSENT" || r.status === "UNEXCUSED").length;
  const excused = records.filter((r) => r.status === "EXCUSED").length;
  const rate    = records.length > 0 ? Math.round((present / records.length) * 100) : 0;

  return (
    <div className="p-4 md:p-6">
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Davomat tarixi</h1>
          <p className="text-gray-500 text-sm mt-0.5">
            {dateFrom === dateTo ? dateFrom : `${dateFrom} — ${dateTo}`}
          </p>
        </div>
        {user && MARK_ROLES.includes(user.role) && (
          <Link
            to="/teacher/attendance"
            className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
          >
            + Davomat kiritish
          </Link>
        )}
      </div>

      {/* Quick date buttons + date range */}
      <div className="flex flex-wrap items-center gap-2 mb-5">
        {[
          { key: "bugun", label: "Bugun" },
          { key: "kecha", label: "Kecha" },
          { key: "hafta", label: "Bu hafta" },
          { key: "oy",    label: "Bu oy" },
        ].map(({ key, label }) => (
          <button
            key={key}
            onClick={() => setQuick(key)}
            className="px-3 py-1.5 bg-white border border-gray-200 hover:border-blue-400 hover:text-blue-700 text-gray-600 rounded-lg text-sm font-medium transition-colors"
          >
            {label}
          </button>
        ))}
        <div className="flex items-center gap-2 ml-2">
          <input
            type="date" value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <span className="text-gray-400">—</span>
          <input
            type="date" value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* Stats cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-5">
        {[
          { label: "Jami",       value: records.length, color: "text-gray-900",  bg: "bg-gray-50",    border: "border-gray-200" },
          { label: "Keldi",      value: present,        color: "text-green-700", bg: "bg-green-50",   border: "border-green-100" },
          { label: "Kelmadi",    value: absent,         color: "text-red-700",   bg: "bg-red-50",     border: "border-red-100" },
          { label: "Sababli",    value: excused,        color: "text-yellow-700",bg: "bg-yellow-50",  border: "border-yellow-100" },
          { label: "Davomat %",  value: `${rate}%`,     color: rate >= 75 ? "text-green-700" : "text-red-600", bg: "bg-blue-50", border: "border-blue-100" },
        ].map(({ label, value, color, bg, border }) => (
          <div key={label} className={`${bg} border ${border} rounded-xl p-4`}>
            <p className="text-xs text-gray-500 mb-1">{label}</p>
            <p className={`text-2xl font-bold ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-4">
        <select
          value={branchFilter}
          onChange={(e) => setBranchFilter(e.target.value)}
          className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="">Barcha filiallar</option>
          {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <select
          value={groupFilter}
          onChange={(e) => setGroupFilter(e.target.value)}
          className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="">Barcha guruhlar</option>
          {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
      </div>

      {/* Status pills */}
      <div className="flex flex-wrap gap-2 mb-4">
        {([
          { key: "", label: "Barchasi" },
          ...Object.entries(STATUS_CONFIG).map(([k, v]) => ({ key: k, label: v.label })),
        ]).map(({ key, label }) => (
          <button
            key={key}
            onClick={() => setStatusFilter(key)}
            className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
              statusFilter === key
                ? "bg-blue-600 text-white"
                : "bg-white border border-gray-200 text-gray-600 hover:border-blue-300"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border overflow-x-auto">
        <table className="w-full text-sm min-w-[680px]">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="text-left px-4 py-3 text-gray-600 font-medium">Bola</th>
              <th className="text-left px-4 py-3 text-gray-600 font-medium">Guruh</th>
              <th className="text-center px-4 py-3 text-gray-600 font-medium">Sana</th>
              <th className="text-center px-4 py-3 text-gray-600 font-medium">Holat</th>
              <th className="text-left px-4 py-3 text-gray-600 font-medium">Sabab</th>
              <th className="text-center px-4 py-3 text-gray-600 font-medium">Ota-ona</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && [...Array(8)].map((_, i) => (
              <tr key={i} className="border-b animate-pulse">
                {[...Array(6)].map((_, j) => (
                  <td key={j} className="px-4 py-3"><div className="h-4 bg-gray-100 rounded" /></td>
                ))}
              </tr>
            ))}
            {!isLoading && records.length === 0 && (
              <tr>
                <td colSpan={6} className="text-center py-12 text-gray-400">
                  <p className="text-2xl mb-2">📋</p>
                  <p>Bu davr uchun davomat ma'lumoti topilmadi</p>
                </td>
              </tr>
            )}
            {records.map((r) => {
              const cfg = STATUS_CONFIG[r.status] ?? { color: "bg-gray-100 text-gray-500", label: r.status, icon: "?" };
              return (
                <tr key={r.id} className="border-b hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium text-gray-900">
                    {r.student_name ?? `Bola #${r.student}`}
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {r.group_name ?? `Guruh #${r.group}`}
                  </td>
                  <td className="px-4 py-3 text-center text-gray-600">{r.lesson_date}</td>
                  <td className="px-4 py-3 text-center">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${cfg.color}`}>
                      {cfg.icon} {cfg.label}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-500 text-xs max-w-[160px] truncate">
                    {r.reason || "—"}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className={`text-xs ${r.parent_notified ? "text-green-600" : "text-gray-400"}`}>
                      {r.parent_notified ? "✓ Xabardor" : "Yo'q"}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {records.length > 0 && (
        <p className="text-sm text-gray-500 mt-3 text-right">Jami {records.length} ta yozuv</p>
      )}
    </div>
  );
}