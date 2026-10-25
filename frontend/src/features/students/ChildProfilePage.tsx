/**
 * §7 Bola profili — drill-down navigatsiya bilan.
 * Tablar: Umumiy · Ota-onalar · Guruh va tarbiyachilar · Davomat · To'lovlar
 * Qabul mezoni №2: bola profilidan ota-ona, tarbiyachi, guruh, filial,
 * davomat va to'lovga o'tish mumkin.
 */

import { useState } from "react";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useParams, useNavigate, Link } from "react-router-dom";
import { api } from "@/api/axios";
import { ResponsibilityHistory } from "@/components/ResponsibilityHistory";
import { useAuthStore } from "@/store/authStore";
import { CopyText, PhoneLink } from "@/components/ui";
import ChildHealthTab, { MEDICAL_STAFF } from "@/features/health/ChildHealthTab";
import ChildInvoicesTab from "@/features/billing/ChildInvoicesTab";
import ChildDocumentsTab from "@/features/documents/ChildDocumentsTab";

interface Child {
  id: number;
  first_name: string;
  last_name: string;
  middle_name: string;
  full_name: string;
  phone: string;
  gender: string;
  birth_date: string | null;
  branch: number | null;
  branch_name: string | null;
  group: number | null;
  group_name: string | null;
  parent: number | null;
  parent_name: string | null;
  parent_phone: string | null;
  status: string;
  status_display: string;
  discount_percent: number;
  scholarship_amount: number;
  enrollment_date: string | null;
  comment: string;
}

interface ScheduleRow {
  weekday_display: string;
  start_time: string;
  end_time: string;
  room: string;
  teacher_name: string | null;
}
interface GroupInfo {
  id: number;
  name: string;
  branch_name: string | null;
  room: string;
  teacher: { name: string; phone: string } | null;
  assistant: { name: string; phone: string } | null;
  schedules: ScheduleRow[];
}
interface PaymentRow {
  id: number;
  amount: number;
  payment_date: string;
  payment_month: number;
  payment_year: number;
  method_display: string;
  status: string;
  status_display: string;
}
interface DebtInfo {
  expected: number;
  gross_expected: number;
  monthly_fee: number;
  monthly_net_fee: number;
  discount_percent: number;
  scholarship_amount: number;
  discount_savings: number;
  total_paid: number;
  debt: number;
  overpayment: number;
  months_calculated: number;
  group_info: GroupInfo | null;
  recent_payments: PaymentRow[];
}
interface AttendanceSummary {
  summary: {
    present: number; absent: number; excused: number;
    unexcused: number; late: number; total: number; attendance_rate: number;
  };
  records: { id: number; lesson_date: string; status: string; status_display: string; reason: string }[];
}

const MONTHS = ["", "Yan", "Fev", "Mar", "Apr", "May", "Iyn", "Iyl", "Avg", "Sen", "Okt", "Noy", "Dek"];
const fmt = (n: number) => new Intl.NumberFormat("uz-UZ").format(Math.round(n || 0));

const STATUS_CLS: Record<string, string> = {
  ACTIVE: "status-badge active", TRIAL: "status-badge info",
  PAUSED: "status-badge pending", LEFT: "status-badge inactive",
  GRADUATED: "status-badge info", ARCHIVED: "status-badge inactive",
};
const PAY_CLS: Record<string, string> = {
  CONFIRMED: "bg-green-100 text-green-700", PENDING: "bg-yellow-100 text-yellow-700",
  CANCELED: "bg-gray-100 text-gray-500", REFUNDED: "bg-red-100 text-red-700",
};
const ATT_CLS: Record<string, string> = {
  PRESENT: "text-green-700", LATE: "text-amber-600",
  ABSENT: "text-rose-600", UNEXCUSED: "text-red-700", EXCUSED: "text-blue-600",
};

const TABS = ["Umumiy", "Ota-onalar", "Guruh va tarbiyachilar", "Davomat", "To'lovlar", "Hisob-fakturalar", "Hujjatlar", "Sog'liq", "Mas'ullar tarixi"] as const;
type Tab = (typeof TABS)[number];

function ageOf(birth: string | null): string {
  if (!birth) return "—";
  const b = new Date(birth);
  const now = new Date();
  let a = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) a--;
  return `${a} yosh`;
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex justify-between items-start gap-4 py-2.5 border-b border-gray-100 last:border-0">
      <span className="text-sm text-gray-500 shrink-0">{label}</span>
      <span className="text-sm font-medium text-gray-900 text-right">{value}</span>
    </div>
  );
}

export default function ChildProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>("Umumiy");

  // §18 Maxfiylik: tibbiy tab faqat vakolatli xodimga ko'rinadi
  const { user } = useAuthStore();
  const canSeeMedical = !!user && MEDICAL_STAFF.includes(user.role);
  // Hamshira moliyaviy ma'lumotni ko'rmaydi
  const canSeeFinance = !!user && user.role !== "NURSE";
  const visibleTabs = TABS.filter((t) => {
    if (t === "Sog'liq") return canSeeMedical;
    if (t === "Hisob-fakturalar" || t === "To'lovlar") return canSeeFinance;
    return true;
  });

  const { data: parentList = [] } = useQuery<{ id: number; full_name: string; phone?: string }[]>({
    queryKey: ["parents-options"],
    queryFn: () => api.get("/parents/?page_size=500").then((r) => r.data.results ?? r.data),
    enabled: tab === "Mas'ullar tarixi",
  });
  const parentOptions = parentList.map((p) => ({ value: String(p.id), label: p.phone ? `${p.full_name} · ${p.phone}` : p.full_name }));

  const nowMonth = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`;

  const { data: child, isLoading } = useQuery<Child>({
    queryKey: ["child", id],
    queryFn: () => api.get(`/students/${id}/`).then((r) => r.data),
    enabled: !!id,
  });

  const { data: debt } = useQuery<DebtInfo>({
    queryKey: ["child-debt", id],
    queryFn: () => api.get(`/students/${id}/debt/`).then((r) => r.data),
    enabled: !!id,
  });

  const { data: att } = useQuery<AttendanceSummary>({
    queryKey: ["child-attendance", id, nowMonth],
    queryFn: () => api.get(`/attendance/student/${id}/monthly/?month=${nowMonth}`).then((r) => r.data),
    enabled: !!id && tab === "Davomat",
  });

  if (isLoading) {
    return (
      <div className="p-4 md:p-6 max-w-5xl mx-auto animate-pulse space-y-4">
        <div className="h-24 bg-white rounded-2xl border" />
        <div className="h-64 bg-white rounded-2xl border" />
      </div>
    );
  }

  if (!child) {
    return (
      <div className="p-6 text-center text-gray-400">
        <p>Bola topilmadi</p>
        <button onClick={() => navigate("/students")} className="mt-3 text-blue-600 underline">← Bolalarga qaytish</button>
      </div>
    );
  }

  const g = debt?.group_info;

  return (
    <div className="min-h-screen pb-10">
      {/* Breadcrumb + sarlavha (§22.2) */}
      <div className="bg-white border-b px-4 md:px-6 py-4">
        <div className="max-w-5xl mx-auto">
          <nav className="text-xs text-gray-400 mb-2">
            <Link to="/students" className="hover:text-blue-600">Bolalar</Link>
            <span className="mx-1.5">/</span>
            <span className="text-gray-600">{child.full_name}</span>
          </nav>
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-lg shrink-0">
              {child.first_name[0]}{child.last_name[0]}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl md:text-2xl font-bold text-gray-900">{child.full_name}</h1>
                <span className={STATUS_CLS[child.status] ?? "status-badge"}>
                  <span className="dot" />{child.status_display}
                </span>
              </div>
              <p className="text-sm text-gray-500 mt-0.5">
                {ageOf(child.birth_date)}
                {child.group_name && <> · {child.group_name}</>}
                {child.branch_name && <> · {child.branch_name}</>}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 md:px-6 pt-4">
        {/* Stat kartalar */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
          <div className="kpi-card !p-3 text-center">
            <p className="text-lg font-bold text-gray-900">{ageOf(child.birth_date)}</p>
            <p className="text-[11px] text-gray-400 mt-0.5">Yoshi</p>
          </div>
          <div className="kpi-card !p-3 text-center">
            <p className="text-lg font-bold text-green-700">{fmt(debt?.total_paid ?? 0)}</p>
            <p className="text-[11px] text-gray-400 mt-0.5">Jami to'langan</p>
          </div>
          <div className="kpi-card !p-3 text-center">
            <p className={`text-lg font-bold ${(debt?.debt ?? 0) > 0 ? "text-rose-600" : "text-gray-900"}`}>
              {fmt(debt?.debt ?? 0)}
            </p>
            <p className="text-[11px] text-gray-400 mt-0.5">Qarzdorlik</p>
          </div>
          <div className="kpi-card !p-3 text-center">
            <p className="text-lg font-bold text-blue-700">{fmt(debt?.monthly_net_fee ?? 0)}</p>
            <p className="text-[11px] text-gray-400 mt-0.5">Oylik (chegirmali)</p>
          </div>
        </div>

        {/* Tablar */}
        <div className="flex gap-1 overflow-x-auto mb-4 border-b border-gray-200">
          {visibleTabs.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 -mb-px transition-colors ${
                tab === t ? "border-blue-600 text-blue-700" : "border-transparent text-gray-500 hover:text-gray-800"
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {/* ===== UMUMIY ===== */}
        {tab === "Umumiy" && (
          <div className="bg-white rounded-2xl border border-gray-200 p-4 md:p-5">
            <Row label="F.I.Sh." value={`${child.last_name} ${child.first_name} ${child.middle_name}`.trim()} />
            <Row label="Tug'ilgan sana" value={child.birth_date ?? "—"} />
            <Row label="Yoshi" value={ageOf(child.birth_date)} />
            <Row label="Jinsi" value={child.gender === "M" ? "O'g'il" : child.gender === "F" ? "Qiz" : "—"} />
            <Row label="Telefon" value={child.phone ? <CopyText value={child.phone} /> : "—"} />
            <Row
              label="Filial"
              value={child.branch_name ? <Link to="/branches" className="text-blue-600 hover:underline">{child.branch_name}</Link> : "—"}
            />
            <Row
              label="Guruh"
              value={child.group ? <Link to={`/groups/${child.group}`} className="text-blue-600 hover:underline">{child.group_name}</Link> : "—"}
            />
            <Row label="Qabul sanasi" value={child.enrollment_date ?? "—"} />
            <Row label="Chegirma" value={Number(child.discount_percent) > 0 ? `${child.discount_percent}%` : "Yo'q"} />
            <Row label="Stipendiya" value={Number(child.scholarship_amount) > 0 ? `${fmt(child.scholarship_amount)} so'm` : "Yo'q"} />
            {child.comment && <Row label="Izoh" value={child.comment} />}
          </div>
        )}

        {/* ===== OTA-ONALAR ===== */}
        {tab === "Ota-onalar" && (
          <div className="bg-white rounded-2xl border border-gray-200 p-4 md:p-5">
            {child.parent_name ? (
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center font-bold text-sm">
                  {child.parent_name.split(" ").map((p) => p[0]).slice(0, 2).join("")}
                </div>
                <div className="flex-1 min-w-0">
                  {/* §8.3 — ota-ona nomi profiliga link */}
                  {child.parent ? (
                    <Link to={`/parents/${child.parent}`} className="font-semibold text-blue-700 hover:underline">
                      {child.parent_name}
                    </Link>
                  ) : (
                    <p className="font-semibold text-gray-900">{child.parent_name}</p>
                  )}
                  <p className="text-xs text-gray-400">Asosiy kontakt · to'lovchi</p>
                </div>
                {child.parent_phone && (
                  <div className="shrink-0 text-sm"><PhoneLink phone={child.parent_phone} size="md" /></div>
                )}
              </div>
            ) : (
              <p className="text-sm text-gray-400 text-center py-6">Ota-ona biriktirilmagan</p>
            )}
          </div>
        )}

        {/* ===== GURUH VA TARBIYACHILAR ===== */}
        {tab === "Guruh va tarbiyachilar" && (
          <div className="bg-white rounded-2xl border border-gray-200 p-4 md:p-5 space-y-4">
            {g ? (
              <>
                <Row
                  label="Guruh"
                  value={<Link to={`/groups/${g.id}`} className="text-blue-600 hover:underline">{g.name}</Link>}
                />
                <Row label="Filial" value={g.branch_name ?? "—"} />
                {g.room && <Row label="Xona" value={g.room} />}

                {g.teacher && (
                  <div className="bg-blue-50/60 border border-blue-100 rounded-xl p-3">
                    <p className="text-xs text-gray-400 mb-0.5">Asosiy tarbiyachi</p>
                    <p className="font-semibold text-gray-900">{g.teacher.name}</p>
                    {g.teacher.phone && <div className="text-xs mt-0.5"><PhoneLink phone={g.teacher.phone} /></div>}
                    <Link to="/employees" className="block text-xs text-blue-600 hover:underline mt-1">Xodim profiliga o'tish →</Link>
                  </div>
                )}
                {g.assistant && (
                  <div className="bg-gray-50 border border-gray-100 rounded-xl p-3">
                    <p className="text-xs text-gray-400 mb-0.5">Yordamchi tarbiyachi</p>
                    <p className="font-semibold text-gray-900">{g.assistant.name}</p>
                    {g.assistant.phone && <div className="text-xs mt-0.5"><PhoneLink phone={g.assistant.phone} /></div>}
                  </div>
                )}

                {g.schedules.length > 0 && (
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-2">Faoliyat jadvali (qaysi kuni qaysi tarbiyachiga)</p>
                    <div className="space-y-1">
                      {g.schedules.map((s, i) => (
                        <div key={i} className="flex items-center justify-between text-xs bg-gray-50 rounded-lg px-3 py-2">
                          <span className="font-medium text-gray-700">{s.weekday_display}</span>
                          <span className="text-gray-500">{s.start_time}–{s.end_time}</span>
                          <span className="text-blue-600 truncate max-w-[130px]">{s.teacher_name ?? "—"}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <p className="text-sm text-gray-400 text-center py-6">Guruh biriktirilmagan</p>
            )}
          </div>
        )}

        {/* ===== DAVOMAT ===== */}
        {tab === "Davomat" && (
          <div className="bg-white rounded-2xl border border-gray-200 p-4 md:p-5">
            {!att ? (
              <p className="text-sm text-gray-400 text-center py-6">Yuklanmoqda...</p>
            ) : att.summary.total === 0 ? (
              <p className="text-sm text-gray-400 text-center py-6">Bu oyda davomat yozuvi yo'q</p>
            ) : (
              <>
                <div className="grid grid-cols-3 md:grid-cols-6 gap-2 mb-4 text-center">
                  {[
                    { l: "Jami", v: att.summary.total, c: "text-gray-900" },
                    { l: "Keldi", v: att.summary.present, c: "text-green-700" },
                    { l: "Kelmadi", v: att.summary.absent, c: "text-rose-600" },
                    { l: "Sababli", v: att.summary.excused, c: "text-blue-600" },
                    { l: "Kechikdi", v: att.summary.late, c: "text-amber-600" },
                    { l: "Foiz", v: `${att.summary.attendance_rate}%`, c: att.summary.attendance_rate >= 75 ? "text-green-700" : "text-rose-600" },
                  ].map((s) => (
                    <div key={s.l} className="bg-gray-50 rounded-lg p-2">
                      <p className={`text-base font-bold ${s.c}`}>{s.v}</p>
                      <p className="text-[10px] text-gray-400">{s.l}</p>
                    </div>
                  ))}
                </div>
                <div className="space-y-1 max-h-80 overflow-y-auto">
                  {att.records.map((r) => (
                    <div key={r.id} className="flex items-center justify-between text-sm border-b border-gray-50 py-2 last:border-0">
                      <span className="text-gray-600">{r.lesson_date}</span>
                      <span className={`font-medium ${ATT_CLS[r.status] ?? "text-gray-600"}`}>{r.status_display}</span>
                      <span className="text-xs text-gray-400 max-w-[40%] truncate">{r.reason || ""}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* ===== TO'LOVLAR ===== */}
        {tab === "To'lovlar" && (
          <div className="space-y-4">
            {debt && (
              <div className="bg-white rounded-2xl border border-gray-200 p-4 md:p-5">
                <Row label="Oylik narx (asl)" value={`${fmt(debt.monthly_fee)} so'm`} />
                {Number(debt.discount_percent) > 0 && <Row label="Chegirma" value={`−${debt.discount_percent}%`} />}
                <Row label="Oylik (chegirma bilan)" value={`${fmt(debt.monthly_net_fee)} so'm`} />
                <Row label="Faol oylar" value={`${debt.months_calculated} oy`} />
                <Row label="To'lashi kerak (jami)" value={<b>{fmt(debt.expected)} so'm</b>} />
                <Row label="Jami to'langan" value={<span className="text-green-700">{fmt(debt.total_paid)} so'm</span>} />
                <Row
                  label={debt.debt > 0 ? "Qarzdorlik" : "Haqdorlik"}
                  value={
                    <span className={debt.debt > 0 ? "text-rose-600 font-bold" : "text-blue-700"}>
                      {fmt(debt.debt > 0 ? debt.debt : debt.overpayment)} so'm
                    </span>
                  }
                />
              </div>
            )}

            <div className="bg-white rounded-2xl border border-gray-200 p-4 md:p-5">
              <p className="font-semibold text-gray-900 mb-3">To'lov tarixi</p>
              {!debt?.recent_payments?.length ? (
                <p className="text-sm text-gray-400 text-center py-4">Hali to'lov qilinmagan</p>
              ) : (
                <>
                  <div className="space-y-1.5">
                    {debt.recent_payments.map((p) => (
                      <div key={p.id} className="flex items-center justify-between bg-gray-50 rounded-lg px-3 py-2">
                        <div>
                          <p className="text-sm font-medium text-gray-900">{fmt(p.amount)} so'm</p>
                          <p className="text-xs text-gray-400">
                            {p.payment_date}
                            {p.payment_month ? ` · ${MONTHS[p.payment_month]} ${p.payment_year}` : ""}
                            {p.method_display ? ` · ${p.method_display}` : ""}
                          </p>
                        </div>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${PAY_CLS[p.status] ?? "bg-gray-100 text-gray-500"}`}>
                          {p.status_display}
                        </span>
                      </div>
                    ))}
                  </div>
                  {/* Google Sheets uslubidagi pastdagi Jami */}
                  <div className="flex items-center justify-between mt-2 pt-2.5 border-t-2 border-gray-200 font-semibold text-gray-800">
                    <span className="text-sm">Jami · {debt.recent_payments.length} ta to'lov</span>
                    <span className="text-green-700 tabular-nums">{fmt(debt.recent_payments.reduce((s, p) => s + Number(p.amount), 0))} so'm</span>
                  </div>
                </>
              )}
              <Link to="/payments" className="block text-xs text-blue-600 hover:underline mt-3">Moliya bo'limiga o'tish →</Link>
            </div>
          </div>
        )}

        {/* ===== HISOB-FAKTURALAR (§14.2) ===== */}
        {tab === "Hisob-fakturalar" && child && <ChildInvoicesTab childId={child.id} />}

        {/* ===== HUJJATLAR (§19) ===== */}
        {tab === "Hujjatlar" && child && <ChildDocumentsTab childId={child.id} />}

        {/* ===== SOG'LIQ (§18.2–18.3) ===== */}
        {tab === "Sog'liq" && canSeeMedical && child && <ChildHealthTab childId={child.id} />}

        {/* ===== MAS'ULLAR TARIXI ===== */}
        {tab === "Mas'ullar tarixi" && child && (
          <div className="bg-white dark:bg-[var(--surface)] rounded-2xl border border-gray-100 dark:border-white/10 p-5">
            <ResponsibilityHistory
              resource="students"
              subjectId={child.id}
              roles={[{ value: "STUDENT_PARENT", label: "Mas'ul ota-ona" }]}
              peopleFor={() => parentOptions}
            />
          </div>
        )}
      </div>
    </div>
  );
}
