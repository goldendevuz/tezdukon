import type { ReactNode } from "react";
import { useState } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useParams, useNavigate } from "react-router-dom";
import { ChevronDown, ChevronRight, Pencil, Trash2, Plus } from "lucide-react";
import toast from "react-hot-toast";
import { api } from "@/api/axios";
import { extractApiError } from "@/api/errors";
import { PhoneLink } from "@/components/ui";
import { ResponsibilityHistory } from "@/components/ResponsibilityHistory";
import ScheduleWizard, { type ScheduleEdit } from "@/features/scheduling/ScheduleWizard";

interface TeacherHistory {
  teacher_id: number;
  name: string;
  phone: string;
  first_date: string;
  last_date: string;
  lessons_count: number;
  is_current: boolean;
}
interface PaymentRow {
  id: number;
  student_name: string;
  amount: number;
  payment_date: string;
  payment_month: number;
  payment_year: number;
  method_display: string;
  status: string;
  status_display: string;
}
interface StudentRow {
  id: number;
  full_name: string;
  phone: string;
  status: string;
  parent_name: string | null;
  parent_phone: string | null;
}
interface RecentLesson {
  date: string;
  present: number;
  absent: number;
  excused: number;
  total: number;
}
interface GroupDetail {
  group: {
    id: number; name: string; branch: number | null; branch_name: string | null; course_name: string | null;
    room: string; capacity: number; status: string; monthly_fee: number;
    start_date: string | null; end_date: string | null; notes: string;
    schedules: { id: number; weekday: number; weekday_display: string; start_time: string; end_time: string; room: string; room_ref: number | null; effective_from: string | null }[];
  };
  teacher: { id: number; name: string; phone: string } | null;
  assistant: { name: string; phone: string } | null;
  teacher_history: TeacherHistory[];
  students: StudentRow[];
  active_count: number;
  finance: { income_total: number; income_month: number; expected_monthly: number; payment_count: number };
  payment_history: PaymentRow[];
  attendance: {
    total: number; present: number; late: number; absent: number;
    unexcused: number; excused: number; rate: number; recent_lessons: RecentLesson[];
  };
}

const MONTHS = ["", "Yan", "Fev", "Mar", "Apr", "May", "Iyn", "Iyl", "Avg", "Sen", "Okt", "Noy", "Dek"];
const fmt = (n: number) => new Intl.NumberFormat("uz-UZ").format(Math.round(n || 0));
const STATUS_LABELS: Record<string, string> = {
  PLANNED: "Rejalashtirilgan", ACTIVE: "Faol", PAUSED: "To'xtatilgan", COMPLETED: "Tugatilgan", ARCHIVED: "Arxiv",
};
const STATUS_COLORS: Record<string, string> = {
  ACTIVE: "bg-green-100 text-green-700", PLANNED: "bg-blue-100 text-blue-700",
  PAUSED: "bg-yellow-100 text-yellow-700", COMPLETED: "bg-gray-100 text-gray-600", ARCHIVED: "bg-gray-100 text-gray-500",
};
const PAY_STATUS_COLORS: Record<string, string> = {
  CONFIRMED: "bg-green-100 text-green-700", PENDING: "bg-yellow-100 text-yellow-700",
  CANCELED: "bg-gray-100 text-gray-500", REFUNDED: "bg-red-100 text-red-700",
};

function Card({ title, children, className = "" }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <div className={`bg-white rounded-2xl border border-gray-200 p-4 ${className}`}>
      {title && <p className="font-semibold text-gray-900 mb-3">{title}</p>}
      {children}
    </div>
  );
}

export default function GroupDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [showWizard, setShowWizard] = useState(false);
  const [editSched, setEditSched] = useState<ScheduleEdit | null>(null);
  const [collapsedMonths, setCollapsedMonths] = useState<Set<string>>(new Set());
  const [allCollapsed, setAllCollapsed] = useState(false);

  const deleteSched = useMutation({
    mutationFn: (schedId: number) => api.delete(`/scheduling/group-schedules/${schedId}/`),
    onSuccess: () => { toast.success("Jadval o'chirildi"); qc.invalidateQueries({ queryKey: ["group-detail", id] }); },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  const { data, isLoading } = useQuery<GroupDetail>({
    queryKey: ["group-detail", id],
    queryFn: () => api.get(`/groups/${id}/detail/`).then((r) => r.data),
    enabled: !!id,
  });

  const { data: teacherList = [] } = useQuery<{ user: number; full_name: string; phone?: string }[]>({
    queryKey: ["teacher-options"],
    queryFn: () => api.get("/employees/?status=ACTIVE&page_size=300").then((r) => r.data.results ?? r.data),
  });
  const teacherOptions = teacherList
    .filter((t) => t.user)
    .map((t) => ({ value: String(t.user), label: t.phone ? `${t.full_name} · ${t.phone}` : t.full_name }));

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 p-4 md:p-6">
        <div className="animate-pulse space-y-4 max-w-5xl mx-auto">
          <div className="h-20 bg-white rounded-2xl border" />
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[...Array(4)].map((_, i) => <div key={i} className="h-20 bg-white rounded-2xl border" />)}
          </div>
          <div className="h-64 bg-white rounded-2xl border" />
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-gray-50 p-6 text-center text-gray-400">
        <p>Guruh topilmadi</p>
        <button onClick={() => navigate("/groups")} className="mt-3 text-blue-600 underline">← Guruhlarga qaytish</button>
      </div>
    );
  }

  const g = data.group;
  const net = data.finance.income_total;

  // Net tushum: CONFIRMED qo'shiladi, REFUNDED ayiriladi, boshqasi (pending/cancel) 0 —
  // shunda "Jami tushum" (income_total) bilan aynan mos keladi.
  const netAmount = (p: PaymentRow) => (p.status === "CONFIRMED" ? Number(p.amount) : p.status === "REFUNDED" ? -Number(p.amount) : 0);
  // To'lov tarixini oylar bo'yicha guruhlash (yangi oylar tepada)
  const payMonths = (() => {
    const map = new Map<string, { key: string; year: number; month: number; rows: PaymentRow[]; total: number }>();
    for (const p of data.payment_history) {
      const key = `${p.payment_year}-${p.payment_month}`;
      let m = map.get(key);
      if (!m) { m = { key, year: p.payment_year, month: p.payment_month, rows: [], total: 0 }; map.set(key, m); }
      m.rows.push(p); m.total += netAmount(p);
    }
    return [...map.values()].sort((a, b) => b.year - a.year || b.month - a.month);
  })();
  const payGrandTotal = data.payment_history.reduce((s, p) => s + netAmount(p), 0);
  const isCollapsed = (key: string) => allCollapsed || collapsedMonths.has(key);
  const toggleMonth = (key: string) => setCollapsedMonths((prev) => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n; });

  return (
    <div className="min-h-screen bg-gray-50 pb-10">
      {/* Header */}
      <div className="bg-white border-b px-4 md:px-6 py-4">
        <div className="max-w-5xl mx-auto">
          <button onClick={() => navigate("/groups")} className="text-sm text-gray-400 hover:text-gray-700 mb-2 flex items-center gap-1">
            <span className="text-lg">‹</span> Guruhlar
          </button>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl md:text-2xl font-bold text-gray-900">{g.name}</h1>
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${STATUS_COLORS[g.status] ?? "bg-gray-100 text-gray-600"}`}>
              {STATUS_LABELS[g.status] ?? g.status}
            </span>
          </div>
          <p className="text-sm text-gray-500 mt-1">
            {g.course_name ? `${g.course_name} · ` : ""}{g.branch_name}
            {g.room ? ` · ${g.room}-xona` : ""}
          </p>
          {g.schedules.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-2">
              {g.schedules.map((s, i) => (
                <span key={i} className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
                  {s.weekday_display.slice(0, 2)} {s.start_time}–{s.end_time}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 md:px-6 pt-4 space-y-4">
        {/* Stat cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: "Bolalar", value: `${data.active_count}${g.capacity ? `/${g.capacity}` : ""}`, color: "text-gray-900" },
            { label: "Jami tushum", value: `${fmt(data.finance.income_total)}`, sub: "so'm", color: "text-green-700" },
            { label: "Bu oy tushum", value: `${fmt(data.finance.income_month)}`, sub: "so'm", color: "text-blue-700" },
            { label: "Davomat", value: `${data.attendance.rate}%`, color: data.attendance.rate >= 75 ? "text-emerald-700" : "text-rose-600" },
          ].map((c) => (
            <div key={c.label} className="bg-white border border-gray-200 rounded-2xl p-3 text-center">
              <p className={`text-lg md:text-xl font-bold ${c.color}`}>{c.value}</p>
              <p className="text-[11px] text-gray-400 mt-0.5">{c.label}{c.sub ? ` (${c.sub})` : ""}</p>
            </div>
          ))}
        </div>

        {/* §17 Jadval + sehrgar */}
        <div className="bg-white border border-gray-200 rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <p className="font-semibold text-gray-900">Dars jadvali</p>
            <button
              onClick={() => { setEditSched(null); setShowWizard((v) => !v); }}
              className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline"
            >
              {showWizard && !editSched ? "Yopish" : <><Plus className="w-4 h-4" /> Jadval qo'shish</>}
            </button>
          </div>
          {g.schedules.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 mb-3">
              {g.schedules.map((s) => (
                <span key={s.id} className="group/sch inline-flex items-center gap-1.5 text-xs bg-gray-100 text-gray-700 pl-2.5 pr-1 py-1 rounded-lg">
                  <span>{s.weekday_display} {s.start_time}–{s.end_time}{s.room ? ` · ${s.room}` : ""}</span>
                  <span className="inline-flex items-center gap-0.5">
                    <button
                      onClick={() => { setShowWizard(false); setEditSched({ id: s.id, weekday: s.weekday, start_time: s.start_time, end_time: s.end_time, room_ref: s.room_ref, effective_from: s.effective_from }); }}
                      title="Tahrirlash" className="p-0.5 rounded hover:bg-white text-gray-400 hover:text-blue-600"><Pencil className="w-3 h-3" /></button>
                    <button
                      onClick={() => { if (window.confirm(`${s.weekday_display} ${s.start_time}–${s.end_time} jadvalini o'chirasizmi?`)) deleteSched.mutate(s.id); }}
                      title="O'chirish" className="p-0.5 rounded hover:bg-white text-gray-400 hover:text-rose-600"><Trash2 className="w-3 h-3" /></button>
                  </span>
                </span>
              ))}
            </div>
          ) : (
            <p className="text-sm text-gray-400 mb-3">Jadval belgilanmagan</p>
          )}
          {editSched && g.branch && (
            <ScheduleWizard
              groupId={g.id}
              branchId={g.branch}
              edit={editSched}
              onSaved={() => { qc.invalidateQueries({ queryKey: ["group-detail", id] }); setEditSched(null); }}
              onClose={() => setEditSched(null)}
            />
          )}
          {showWizard && !editSched && g.branch && (
            <ScheduleWizard
              groupId={g.id}
              branchId={g.branch}
              onSaved={() => { qc.invalidateQueries({ queryKey: ["group-detail", id] }); setShowWizard(false); }}
              onClose={() => setShowWizard(false)}
            />
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Tarbiyachi + tarix */}
          <Card title="Tarbiyachi">
            {data.teacher ? (
              <div className="flex items-center gap-3 mb-3">
                <div className="w-11 h-11 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
                  {data.teacher.name?.split(" ").map((p) => p[0]).slice(0, 2).join("")}
                </div>
                <div>
                  <p className="font-semibold text-gray-900">{data.teacher.name}</p>
                  <p className="text-xs text-gray-400 flex items-center gap-1.5">{data.teacher.phone ? <PhoneLink phone={data.teacher.phone} /> : "Tel yo'q"} <span>· Joriy tarbiyachi</span></p>
                </div>
              </div>
            ) : <p className="text-sm text-gray-400 mb-3">Tarbiyachi biriktirilmagan</p>}

            {data.assistant && (
              <div className="text-sm text-gray-600 mb-3 bg-gray-50 rounded-lg px-3 py-2">
                Yordamchi: <span className="font-medium text-gray-800">{data.assistant.name}</span>
              </div>
            )}

            {/* Tarbiyachi almashish tarixi */}
            <p className="text-xs font-medium text-gray-500 mb-2 mt-2">Dars o'tgan tarbiyachilar tarixi</p>
            {data.teacher_history.length > 0 ? (
              <div className="space-y-2">
                {data.teacher_history.map((t) => (
                  <div key={t.teacher_id} className="flex items-center gap-2 text-sm">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${t.is_current ? "bg-green-500" : "bg-gray-300"}`} />
                    <span className="font-medium text-gray-800">{t.name}</span>
                    {t.is_current && <span className="text-[10px] bg-green-100 text-green-700 px-1.5 rounded">joriy</span>}
                    <span className="text-xs text-gray-400 ml-auto">
                      {t.first_date} – {t.last_date} · {t.lessons_count} dars
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-gray-400">Hali dars o'tilmagan (jadval yaratilmagan)</p>
            )}
          </Card>

          {/* Moliya */}
          <Card title="Moliyaviy holat">
            <div className="grid grid-cols-2 gap-2 mb-3">
              <Stat label="Jami tushum" value={`${fmt(data.finance.income_total)} so'm`} cls="text-green-700" />
              <Stat label="Bu oy" value={`${fmt(data.finance.income_month)} so'm`} cls="text-blue-700" />
              <Stat label="Kutilgan (oylik)" value={`${fmt(data.finance.expected_monthly)} so'm`} />
              <Stat label="To'lovlar soni" value={`${data.finance.payment_count} ta`} />
            </div>
            <p className="text-[11px] text-gray-400">
              Kutilgan oylik = {data.active_count} bola × {fmt(g.monthly_fee)} so'm
            </p>
            {net < 0 && <p className="text-xs text-rose-600 mt-1">Diqqat: tushum manfiy (qaytarishlar ko'p)</p>}
          </Card>
        </div>

        {/* To'lov tarixi — oylar bo'yicha guruhlangan */}
        <div className="bg-white rounded-2xl border border-gray-200 p-4">
          <div className="flex items-center justify-between mb-3">
            <p className="font-semibold text-gray-900">To'lov tarixi <span className="text-gray-400 font-normal">({data.payment_history.length})</span></p>
            {payMonths.length > 1 && (
              <button onClick={() => { setAllCollapsed((v) => !v); setCollapsedMonths(new Set()); }} className="text-xs text-primary-600 hover:underline">
                {allCollapsed ? "Oylarni ochish" : "Faqat oylik jami"}
              </button>
            )}
          </div>
          {data.payment_history.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-4">Bu guruhdan to'lov yo'q</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[520px]">
                <thead className="text-xs text-gray-400 border-b border-gray-100">
                  <tr>
                    <th className="text-left py-2 font-medium">Bola</th>
                    <th className="text-right py-2 font-medium">Summa</th>
                    <th className="text-center py-2 font-medium">Sana</th>
                    <th className="text-center py-2 font-medium">Usul</th>
                    <th className="text-center py-2 font-medium">Holat</th>
                  </tr>
                </thead>
                {payMonths.map((m) => {
                  const collapsed = isCollapsed(m.key);
                  return (
                    <tbody key={m.key}>
                      {/* Oy sarlavhasi + oylik jami */}
                      <tr className="bg-gray-50 border-y border-gray-100 cursor-pointer hover:bg-gray-100" onClick={() => toggleMonth(m.key)}>
                        <td colSpan={5} className="py-1.5 px-1">
                          <div className="flex items-center justify-between">
                            <span className="inline-flex items-center gap-1 font-semibold text-gray-700">
                              {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                              {MONTHS[m.month]} {m.year} <span className="text-gray-400 font-normal">· {m.rows.length} ta</span>
                            </span>
                            <span className="font-semibold text-green-700 tabular-nums">{fmt(m.total)} so'm</span>
                          </div>
                        </td>
                      </tr>
                      {/* Oy ichidagi to'lovlar */}
                      {!collapsed && m.rows.map((p) => (
                        <tr key={p.id} className="border-b border-gray-50">
                          <td className="py-2 pl-5 text-gray-800">{p.student_name}</td>
                          <td className="py-2 text-right text-gray-900 tabular-nums">{fmt(p.amount)}</td>
                          <td className="py-2 text-center text-gray-500 text-xs">{p.payment_date}</td>
                          <td className="py-2 text-center text-gray-500 text-xs">{p.method_display}</td>
                          <td className="py-2 text-center">
                            <span className={`text-[10px] px-2 py-0.5 rounded-full ${PAY_STATUS_COLORS[p.status] ?? "bg-gray-100 text-gray-500"}`}>{p.status_display}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  );
                })}
                {/* Umumiy Jami */}
                <tfoot>
                  <tr className="border-t-2 border-gray-300 font-bold text-gray-900">
                    <td className="py-2.5">Jami tushum <span className="text-gray-400 font-normal">· {data.payment_history.length} ta to'lov</span></td>
                    <td className="py-2.5 text-right text-green-700 tabular-nums">{fmt(payGrandTotal)} so'm</td>
                    <td colSpan={3} />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Bolalar */}
          <Card title={`Bolalar (${data.active_count} faol)`}>
            {data.students.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-4">Bola yo'q</p>
            ) : (
              <div className="space-y-1.5 max-h-80 overflow-y-auto">
                {data.students.map((s, i) => (
                  <div key={s.id} className="flex items-center gap-2.5 py-1.5 border-b border-gray-50 last:border-0">
                    <span className="w-6 h-6 rounded-full bg-gray-100 text-gray-500 text-xs flex items-center justify-center shrink-0">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-gray-800 truncate">{s.full_name}</p>
                      {(s.phone || s.parent_name) && (
                        <p className="text-xs text-gray-400 truncate flex items-center gap-1.5">
                          {s.phone && <PhoneLink phone={s.phone} />}{s.parent_name ? <span className="truncate">· Ota-ona: {s.parent_name}</span> : null}
                        </p>
                      )}
                    </div>
                    {s.status !== "ACTIVE" && (
                      <span className="text-[10px] bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded shrink-0">{s.status}</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Davomat */}
          <Card title="Davomat">
            <div className="grid grid-cols-3 gap-2 mb-3 text-center">
              <Stat label="Jami dars" value={String(data.attendance.total)} />
              <Stat label="Keldi" value={String(data.attendance.present + data.attendance.late)} cls="text-green-700" />
              <Stat label="Kelmadi" value={String(data.attendance.absent + data.attendance.unexcused)} cls="text-rose-600" />
            </div>
            {data.attendance.recent_lessons.length > 0 ? (
              <>
                <p className="text-xs font-medium text-gray-500 mb-2">Oxirgi darslar</p>
                <div className="space-y-1.5 max-h-56 overflow-y-auto">
                  {data.attendance.recent_lessons.map((l) => (
                    <div key={l.date} className="flex items-center justify-between text-sm bg-gray-50 rounded-lg px-3 py-1.5">
                      <span className="text-gray-600">{l.date}</span>
                      <span className="text-xs">
                        <span className="text-green-600 font-medium">{l.present} keldi</span>
                        {l.absent > 0 && <span className="text-rose-600 font-medium"> · {l.absent} yo'q</span>}
                        {l.excused > 0 && <span className="text-amber-600"> · {l.excused} sababli</span>}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-xs text-gray-400 text-center py-2">Davomat kiritilmagan</p>
            )}
          </Card>

          {/* Mas'ullar tarixi — tarbiyachi almashinuvi */}
          <Card title="Mas'ullar tarixi">
            <ResponsibilityHistory
              resource="groups"
              subjectId={data.group.id}
              roles={[
                { value: "GROUP_TEACHER", label: "Guruh tarbiyachisi" },
                { value: "GROUP_ASSISTANT", label: "Yordamchi tarbiyachi" },
              ]}
              peopleFor={() => teacherOptions}
              showHeading={false}
            />
          </Card>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, cls = "text-gray-900" }: { label: string; value: string; cls?: string }) {
  return (
    <div className="bg-gray-50 rounded-lg p-2 text-center">
      <p className={`text-sm font-bold ${cls}`}>{value}</p>
      <p className="text-[10px] text-gray-400 mt-0.5">{label}</p>
    </div>
  );
}
