/**
 * §13.3 Lead kartasi — bosqichni o'zgartirish, tarix, §13.4 qabul qilish.
 */

import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { api } from "@/api/axios";
import { extractApiError } from "@/api/errors";
import { PhoneLink } from "@/components/ui";
import type { Lead, StatusHistory } from "./types";
import { FUNNEL_STAGES, LOST_STAGES, STATUS_CLS, isLostStatus } from "./types";

function unwrap<T>(d: any): T[] {
  return Array.isArray(d) ? d : d?.results ?? [];
}

export default function LeadDrawer({
  lead, onClose, onChanged,
}: { lead: Lead; onClose: () => void; onChanged: () => void }) {
  const [tab, setTab] = useState<"info" | "history">("info");
  const [showConvert, setShowConvert] = useState(false);
  const isConverted = lead.status === "CONVERTED";

  const { data: history } = useQuery({
    queryKey: ["lead-history", lead.id],
    queryFn: () => api.get(`/leads/${lead.id}/history/`).then((r) => r.data),
    enabled: tab === "history",
  });

  const changeStatus = useMutation({
    mutationFn: ({ status, lost_reason }: { status: string; lost_reason?: string }) =>
      api.post(`/leads/${lead.id}/change-status/`, { status, lost_reason }),
    onSuccess: () => {
      toast.success("Bosqich yangilandi");
      onChanged();
    },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  function handleStage(status: string) {
    if (isLostStatus(status)) {
      const reason = window.prompt("Yo'qotish sababi:");
      if (!reason?.trim()) return;
      changeStatus.mutate({ status, lost_reason: reason });
    } else {
      changeStatus.mutate({ status });
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex justify-end z-50" onClick={onClose}>
      <div className="bg-white w-full max-w-md h-full overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        {/* Sarlavha */}
        <div className="p-5 border-b sticky top-0 bg-white z-10">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-bold text-gray-900">{lead.full_name}</h2>
              <div className="text-sm mt-0.5"><PhoneLink phone={lead.phone} /></div>
            </div>
            <button onClick={onClose} className="text-gray-400 hover:text-gray-700 text-xl">✕</button>
          </div>
          <span className={`inline-block mt-2 text-[11px] px-2 py-0.5 rounded-full font-medium ${STATUS_CLS[lead.status] ?? "bg-gray-100 text-gray-500"}`}>
            {lead.status_display}
          </span>
        </div>

        {/* Tablar */}
        <div className="flex gap-1 px-5 border-b">
          {(["info", "history"] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`px-3 py-2.5 text-sm font-medium border-b-2 -mb-px ${tab === t ? "border-blue-600 text-blue-700" : "border-transparent text-gray-500"}`}>
              {t === "info" ? "Ma'lumot" : "Tarix"}
            </button>
          ))}
        </div>

        {tab === "info" ? (
          <div className="p-5 space-y-4">
            {/* Karta ma'lumotlari */}
            <div className="space-y-1 text-sm">
              <Row label="Ota-ona" value={lead.parent_name} />
              <Row label="Bola" value={lead.child_name} />
              <Row label="Filial" value={lead.branch_name} />
              <Row label="Qiziqqan guruh" value={lead.group_name} />
              <Row label="Manba" value={lead.source_display} />
              <Row label="Kutilgan boshlanish" value={lead.expected_start_date} />
              {lead.comment && <Row label="Izoh" value={lead.comment} />}
              {lead.lost_reason && <Row label="Yo'qotish sababi" value={lead.lost_reason} />}
            </div>

            {isConverted ? (
              <div className="bg-green-50 border border-green-100 rounded-xl p-3">
                <p className="text-sm text-green-800 font-medium">✓ Qabul qilingan</p>
                {lead.converted_student && (
                  <Link to={`/students/${lead.converted_student}`} className="text-sm text-blue-600 hover:underline">
                    {lead.converted_student_name} profilига o'tish →
                  </Link>
                )}
              </div>
            ) : (
              <>
                {/* Keyingi bosqich */}
                <div>
                  <p className="text-xs font-semibold text-gray-500 mb-2">Bosqichni o'zgartirish</p>
                  <div className="flex flex-wrap gap-1.5">
                    {FUNNEL_STAGES.filter((s) => s.value !== "CONVERTED" && s.value !== lead.status).map((s) => (
                      <button key={s.value} onClick={() => handleStage(s.value)} disabled={changeStatus.isPending} className="text-xs px-2.5 py-1 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-700">
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Yo'qotish */}
                <div>
                  <p className="text-xs font-semibold text-gray-500 mb-2">Yo'qotish / rad etish</p>
                  <div className="flex flex-wrap gap-1.5">
                    {LOST_STAGES.filter((s) => s.value !== lead.status).map((s) => (
                      <button key={s.value} onClick={() => handleStage(s.value)} disabled={changeStatus.isPending} className="text-xs px-2.5 py-1 rounded-full bg-red-50 hover:bg-red-100 text-red-600">
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* §13.4 Qabul qilish */}
                <button onClick={() => setShowConvert(true)} className="btn-primary w-full">
                  Qabul qilish (bola + ota-ona + hisob-faktura)
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="p-5">
            {!history ? (
              <div className="h-24 animate-pulse bg-gray-50 rounded-xl" />
            ) : unwrap<StatusHistory>(history).length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-6">Tarix yo'q</p>
            ) : (
              <div className="space-y-3">
                {unwrap<StatusHistory>(history).map((h) => (
                  <div key={h.id} className="flex gap-3">
                    <div className="w-2 h-2 rounded-full bg-blue-500 mt-1.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm text-gray-900">
                        {h.old_status_display && <span className="text-gray-400">{h.old_status_display} → </span>}
                        {h.new_status_display}
                      </p>
                      <p className="text-xs text-gray-400">
                        {new Date(h.created_at).toLocaleString("uz-UZ")}
                        {h.changed_by_name && ` · ${h.changed_by_name}`}
                      </p>
                      {h.comment && <p className="text-xs text-gray-500 mt-0.5">{h.comment}</p>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {showConvert && (
          <ConvertModal lead={lead} onClose={() => setShowConvert(false)} onDone={() => { setShowConvert(false); onChanged(); }} />
        )}
      </div>
    </div>
  );
}

function ConvertModal({ lead, onClose, onDone }: { lead: Lead; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({
    group_id: lead.interested_group ? String(lead.interested_group) : "",
    child_first_name: lead.child_name || lead.first_name,
    child_last_name: lead.last_name,
    birth_date: "",
    create_invoice: true,
    create_account: false,
  });
  const [result, setResult] = useState<any>(null);

  const { data: groups = [] } = useQuery({
    queryKey: ["convert-groups", lead.branch],
    queryFn: () => api.get(`/groups/?status=ACTIVE&page_size=100${lead.branch ? `&branch=${lead.branch}` : ""}`).then((r) => unwrap<any>(r.data)),
  });

  const convert = useMutation({
    mutationFn: () =>
      api.post(`/leads/${lead.id}/convert/`, {
        group_id: f.group_id ? Number(f.group_id) : undefined,
        child_first_name: f.child_first_name,
        child_last_name: f.child_last_name,
        birth_date: f.birth_date || undefined,
        create_invoice: f.create_invoice,
        create_account: f.create_account,
      }),
    onSuccess: (r) => setResult(r.data),
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60] p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-md p-5 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        {result ? (
          <div className="text-center">
            <p className="text-3xl mb-2">✅</p>
            <h3 className="font-bold text-gray-900 mb-1">Qabul qilindi</h3>
            <p className="text-sm text-gray-600 mb-1">{result.student_name}</p>
            {result.invoice_number && <p className="text-xs text-gray-400">Hisob-faktura: {result.invoice_number}</p>}
            {result.temp_password && (
              <p className="text-xs bg-amber-50 border border-amber-200 rounded-lg p-2 mt-2">
                Vaqtinchalik parol: <b>{result.temp_password}</b>
              </p>
            )}
            <button onClick={onDone} className="btn-primary w-full mt-4">Yopish</button>
          </div>
        ) : (
          <>
            <h3 className="font-bold text-gray-900 mb-4">Qabul qilish</h3>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <input value={f.child_first_name} onChange={(e) => setF({ ...f, child_first_name: e.target.value })} placeholder="Bola ismi" className="ds-input" />
                <input value={f.child_last_name} onChange={(e) => setF({ ...f, child_last_name: e.target.value })} placeholder="Familiya" className="ds-input" />
              </div>
              <div>
                <label className="text-xs text-gray-500">Tug'ilgan sana</label>
                <input type="date" value={f.birth_date} onChange={(e) => setF({ ...f, birth_date: e.target.value })} className="ds-input w-full" />
              </div>
              <select value={f.group_id} onChange={(e) => setF({ ...f, group_id: e.target.value })} className="ds-input w-full">
                <option value="">Guruh tanlanmagan</option>
                {groups.map((g: any) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input type="checkbox" checked={f.create_invoice} onChange={(e) => setF({ ...f, create_invoice: e.target.checked })} />
                Boshlang'ich hisob-faktura yaratish
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input type="checkbox" checked={f.create_account} onChange={(e) => setF({ ...f, create_account: e.target.checked })} />
                Ota-ona akkaunti yaratish
              </label>
            </div>
            <div className="flex gap-2 mt-4">
              <button onClick={() => convert.mutate()} disabled={!f.child_first_name.trim() || convert.isPending} className="btn-primary flex-1 disabled:opacity-40">
                {convert.isPending ? "Bajarilmoqda..." : "Qabul qilish"}
              </button>
              <button onClick={onClose} className="btn-secondary">Bekor</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div className="flex justify-between gap-3 py-1">
      <span className="text-gray-500 shrink-0">{label}</span>
      <span className="text-gray-900 font-medium text-right">{value}</span>
    </div>
  );
}
