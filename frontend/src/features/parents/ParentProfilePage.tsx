/**
 * §8.1 Ota-ona profili — "Farzandlari" tabi orqali bola profiliga drill-down.
 * §8.3: Ota-ona profilidan barcha bolalar, guruhlari, tarbiyachilari,
 *       davomat va to'lov holati ko'rinadi.
 */

import { useState } from "react";
import type { ReactNode } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useParams, useNavigate, Link } from "react-router-dom";
import toast from "react-hot-toast";
import { api } from "@/api/axios";
import { PhoneLink } from "@/components/ui";
import { extractApiError } from "@/api/errors";

interface ChildRow {
  id: number;
  full_name: string;
  status: string;
  status_display: string;
  birth_date: string | null;
  group_id: number | null;
  group_name: string | null;
  branch_name: string | null;
  teacher_name: string | null;
  debt: number;
  attendance_rate: number | null;
  attendance_total: number;
}

interface ParentProfile {
  parent: {
    id: number;
    full_name: string;
    phone: string;
    secondary_phone: string;
    address: string;
    telegram_username: string;
    has_telegram: boolean;
    has_account: boolean;
    is_active: boolean;
    notify_attendance: boolean;
    notify_payment: boolean;
    notify_debt: boolean;
  };
  children: ChildRow[];
  totals: { children_count: number; total_debt: number };
}

const fmt = (n: number) => new Intl.NumberFormat("uz-UZ").format(Math.round(n || 0));

const STATUS_CLS: Record<string, string> = {
  ACTIVE: "status-badge active", TRIAL: "status-badge info",
  PAUSED: "status-badge pending", LEFT: "status-badge inactive",
  GRADUATED: "status-badge info", ARCHIVED: "status-badge inactive",
};

const TABS = ["Farzandlari", "Umumiy ma'lumot", "Bildirishnoma sozlamalari"] as const;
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

interface AccountResult {
  created: boolean;
  login_phone: string;
  temporary_password: string | null;
  message: string;
}

export default function ParentProfilePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>("Farzandlari");
  const [account, setAccount] = useState<AccountResult | null>(null);

  const { data, isLoading } = useQuery<ParentProfile>({
    queryKey: ["parent-profile", id],
    queryFn: () => api.get(`/parents/${id}/profile/`).then((r) => r.data),
    enabled: !!id,
  });

  // §17.5 — kirish akkaunti yaratish
  const accountMutation = useMutation({
    mutationFn: () => api.post(`/parents/${id}/create-account/`).then((r) => r.data as AccountResult),
    onSuccess: (res) => {
      setAccount(res);
      toast.success(res.message);
      qc.invalidateQueries({ queryKey: ["parent-profile", id] });
    },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  if (isLoading) {
    return (
      <div className="p-4 md:p-6 max-w-5xl mx-auto animate-pulse space-y-4">
        <div className="h-24 bg-white rounded-2xl border" />
        <div className="h-64 bg-white rounded-2xl border" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-6 text-center text-gray-400">
        <p>Ota-ona topilmadi</p>
        <button onClick={() => navigate("/students")} className="mt-3 text-blue-600 underline">← Bolalarga qaytish</button>
      </div>
    );
  }

  const p = data.parent;
  const initials = p.full_name.split(" ").map((x) => x[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="min-h-screen pb-10">
      {/* Breadcrumb + sarlavha */}
      <div className="bg-white border-b px-4 md:px-6 py-4">
        <div className="max-w-5xl mx-auto">
          <nav className="text-xs text-gray-400 mb-2">
            <Link to="/students" className="hover:text-blue-600">Bolalar</Link>
            <span className="mx-1.5">/</span>
            <span className="text-gray-600">Ota-ona: {p.full_name}</span>
          </nav>
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center font-bold text-lg shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl md:text-2xl font-bold text-gray-900">{p.full_name}</h1>
                <span className={p.is_active ? "status-badge active" : "status-badge inactive"}>
                  <span className="dot" />{p.is_active ? "Faol" : "Nofaol"}
                </span>
                {p.has_telegram && (
                  <span className="status-badge info"><span className="dot" />Telegram ulangan</span>
                )}
              </div>
              <p className="text-sm text-gray-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
                <PhoneLink phone={p.phone} /> <span>· {data.totals.children_count} ta farzand</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 md:px-6 pt-4">
        {/* Stat kartalar */}
        <div className="grid grid-cols-3 gap-3 mb-4">
          <div className="kpi-card !p-3 text-center">
            <p className="text-lg font-bold text-gray-900">{data.totals.children_count}</p>
            <p className="text-[11px] text-gray-400 mt-0.5">Farzandlar</p>
          </div>
          <div className="kpi-card !p-3 text-center">
            <p className={`text-lg font-bold ${data.totals.total_debt > 0 ? "text-rose-600" : "text-green-700"}`}>
              {fmt(data.totals.total_debt)}
            </p>
            <p className="text-[11px] text-gray-400 mt-0.5">Umumiy qarzdorlik</p>
          </div>
          <div className="kpi-card !p-3 text-center">
            <a href={`tel:${p.phone}`} className="text-lg font-bold text-blue-700 hover:underline">📞</a>
            <p className="text-[11px] text-gray-400 mt-0.5">Bog'lanish</p>
          </div>
        </div>

        {/* Tablar */}
        <div className="flex gap-1 overflow-x-auto mb-4 border-b border-gray-200">
          {TABS.map((t) => (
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

        {/* ===== FARZANDLARI (§8.3) ===== */}
        {tab === "Farzandlari" && (
          <div className="space-y-3">
            {data.children.length === 0 ? (
              <div className="bg-white rounded-2xl border p-10 text-center text-gray-400">
                <p className="text-3xl mb-2">👶</p>
                <p>Farzand biriktirilmagan</p>
              </div>
            ) : (
              data.children.map((c) => (
                <div key={c.id} className="bg-white rounded-2xl border border-gray-200 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                    <div className="min-w-0">
                      <Link to={`/students/${c.id}`} className="font-bold text-blue-700 hover:underline">
                        {c.full_name}
                      </Link>
                      <p className="text-xs text-gray-400 mt-0.5">
                        {ageOf(c.birth_date)}
                        {c.branch_name && <> · {c.branch_name}</>}
                      </p>
                    </div>
                    <span className={STATUS_CLS[c.status] ?? "status-badge"}>
                      <span className="dot" />{c.status_display}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
                    <div className="bg-gray-50 rounded-lg p-2 text-center">
                      <p className="text-sm font-bold text-gray-900 truncate">
                        {c.group_id ? (
                          <Link to={`/groups/${c.group_id}`} className="text-blue-700 hover:underline">{c.group_name}</Link>
                        ) : "—"}
                      </p>
                      <p className="text-[10px] text-gray-400">Guruh</p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-2 text-center">
                      <p className="text-sm font-bold text-gray-900 truncate">{c.teacher_name ?? "—"}</p>
                      <p className="text-[10px] text-gray-400">Tarbiyachi</p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-2 text-center">
                      <p className={`text-sm font-bold ${c.debt > 0 ? "text-rose-600" : "text-green-700"}`}>
                        {fmt(c.debt)}
                      </p>
                      <p className="text-[10px] text-gray-400">Qarzdorlik</p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-2 text-center">
                      <p className="text-sm font-bold text-gray-900">
                        {c.attendance_rate === null ? "—" : `${c.attendance_rate}%`}
                      </p>
                      <p className="text-[10px] text-gray-400">Bu oy davomat</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-3 border-t border-gray-100">
                    <Link to={`/students/${c.id}`} className="text-xs text-blue-600 hover:underline">Bola profili →</Link>
                    {c.group_id && (
                      <Link to={`/groups/${c.group_id}`} className="text-xs text-blue-600 hover:underline">Guruh →</Link>
                    )}
                    <Link to="/payments" className="text-xs text-blue-600 hover:underline">To'lovlar →</Link>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* ===== UMUMIY ===== */}
        {tab === "Umumiy ma'lumot" && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-gray-200 p-4 md:p-5">
              <Row label="F.I.Sh." value={p.full_name} />
              <Row label="Asosiy telefon" value={<a href={`tel:${p.phone}`} className="text-blue-600 hover:underline">{p.phone}</a>} />
              <Row label="Qo'shimcha telefon" value={p.secondary_phone || "—"} />
              <Row label="Manzil" value={p.address || "—"} />
              <Row label="Telegram" value={p.has_telegram ? (p.telegram_username ? `@${p.telegram_username}` : "Ulangan") : "Ulanmagan"} />
              <Row label="Holat" value={p.is_active ? "Faol" : "Nofaol"} />
            </div>

            {/* §17.5 — kirish akkaunti */}
            <div className="bg-white rounded-2xl border border-gray-200 p-4 md:p-5">
              <p className="font-semibold text-gray-900 mb-1">Kirish akkaunti</p>
              <p className="text-xs text-gray-500 mb-3">
                Ota-ona shaxsiy kabinetga telefon raqami orqali kiradi va faqat o'z farzandlarini ko'radi.
              </p>

              {p.has_account ? (
                <div className="flex items-center gap-2">
                  <span className="status-badge active"><span className="dot" />Akkaunt mavjud</span>
                  <span className="text-xs text-gray-500">login: {p.phone}</span>
                </div>
              ) : (
                <button
                  onClick={() => accountMutation.mutate()}
                  disabled={accountMutation.isPending}
                  className="btn-primary"
                >
                  {accountMutation.isPending ? "Yaratilmoqda..." : "Akkaunt yaratish"}
                </button>
              )}

              {account?.temporary_password && (
                <div className="mt-3 bg-amber-50 border border-amber-200 rounded-xl p-3">
                  <p className="text-xs font-semibold text-amber-800 mb-1.5">
                    Vaqtinchalik parol — faqat hozir ko'rsatiladi, ota-onaga xavfsiz yetkazing:
                  </p>
                  <div className="flex items-center gap-2 text-sm">
                    <code className="bg-white border border-amber-200 rounded px-2 py-1">{account.login_phone}</code>
                    <span className="text-amber-700">/</span>
                    <code className="bg-white border border-amber-200 rounded px-2 py-1 font-bold">{account.temporary_password}</code>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ===== BILDIRISHNOMA ===== */}
        {tab === "Bildirishnoma sozlamalari" && (
          <div className="bg-white rounded-2xl border border-gray-200 p-4 md:p-5">
            {[
              { l: "Davomat haqida xabar", v: p.notify_attendance },
              { l: "To'lov haqida xabar", v: p.notify_payment },
              { l: "Qarzdorlik eslatmasi", v: p.notify_debt },
            ].map((x) => (
              <Row
                key={x.l}
                label={x.l}
                value={
                  <span className={x.v ? "status-badge active" : "status-badge inactive"}>
                    <span className="dot" />{x.v ? "Yoqilgan" : "O'chirilgan"}
                  </span>
                }
              />
            ))}
            <p className="text-xs text-gray-400 mt-3">
              Sozlamalarni ota-ona o'z kabinetidan yoki admin panelidan o'zgartiradi.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
