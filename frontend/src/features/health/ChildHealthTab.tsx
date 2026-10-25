/**
 * §18.2 Sog'liq profili + emlashlar + §18.3 dori tayinlovlari.
 * Faqat vakolatli xodim ko'radi (egasi, super admin, filial admini, hamshira).
 */

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { api } from "@/api/axios";
import { extractApiError } from "@/api/errors";
import { useAuthStore } from "@/store/authStore";

export const MEDICAL_STAFF = ["OWNER", "SUPER_ADMIN", "BRANCH_ADMIN", "NURSE"];

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

const MED_STATUS: Record<string, { label: string; cls: string }> = {
  PENDING: { label: "Tasdiq kutilmoqda", cls: "bg-amber-100 text-amber-700" },
  ACTIVE: { label: "Amalda", cls: "bg-green-100 text-green-700" },
  COMPLETED: { label: "Yakunlangan", cls: "bg-gray-100 text-gray-600" },
  CANCELED: { label: "Bekor qilingan", cls: "bg-red-100 text-red-700" },
};

interface HealthProfile {
  id: number;
  student: number;
  blood_group: string;
  blood_group_display: string;
  allergies: string;
  allergy_list: string[];
  chronic_conditions: string;
  doctor_recommendation: string;
  allowed_medications: string;
  forbidden_medications: string;
  has_medical_certificate: boolean;
  certificate_valid_until: string | null;
  certificate_is_expired: boolean;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  emergency_contact_relation: string;
}

interface MedicationOrder {
  id: number;
  medication_name: string;
  dosage: string;
  schedule_note: string;
  start_date: string;
  end_date: string;
  status: string;
  status_display: string;
  parent_consent: boolean;
  doctor_document_note: string;
  cancel_reason: string;
  is_active_today: boolean;
  responsible_name: string;
  administrations: Array<{
    id: number;
    given_at: string;
    dose_given: string;
    given_by_name: string;
    note: string;
  }>;
}

function unwrap<T>(d: any): T[] {
  return Array.isArray(d) ? d : d?.results ?? [];
}

export default function ChildHealthTab({ childId }: { childId: number }) {
  const qc = useQueryClient();

  const { data: profiles, isLoading } = useQuery({
    queryKey: ["health-profile", childId],
    queryFn: () => api.get(`/medical/profiles/?student=${childId}`).then((r) => r.data),
  });
  const profile: HealthProfile | null = unwrap<HealthProfile>(profiles)[0] ?? null;

  const { data: meds } = useQuery({
    queryKey: ["medications", childId],
    queryFn: () => api.get(`/medical/medications/?student=${childId}`).then((r) => r.data),
  });
  const orders = unwrap<MedicationOrder>(meds);

  const createProfile = useMutation({
    mutationFn: () => api.post("/medical/profiles/", { student: childId }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["health-profile", childId] }),
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  if (isLoading) return <div className="h-40 bg-white rounded-2xl border animate-pulse" />;

  if (!profile) {
    return (
      <div className="bg-white rounded-2xl border p-10 text-center">
        <p className="text-3xl mb-2">🩺</p>
        <p className="text-gray-500 mb-4">Sog'liq profili to'ldirilmagan</p>
        <button onClick={() => createProfile.mutate()} disabled={createProfile.isPending} className="btn-primary">
          {createProfile.isPending ? "Yaratilmoqda..." : "Profil yaratish"}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <ProfileCard profile={profile} />
      <MedicationsCard childId={childId} orders={orders} />
    </div>
  );
}

function ProfileCard({ profile }: { profile: HealthProfile }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(profile);

  const save = useMutation({
    mutationFn: () =>
      api.patch(`/medical/profiles/${profile.id}/`, {
        blood_group: form.blood_group,
        allergies: form.allergies,
        chronic_conditions: form.chronic_conditions,
        doctor_recommendation: form.doctor_recommendation,
        allowed_medications: form.allowed_medications,
        forbidden_medications: form.forbidden_medications,
        has_medical_certificate: form.has_medical_certificate,
        certificate_valid_until: form.certificate_valid_until || null,
        emergency_contact_name: form.emergency_contact_name,
        emergency_contact_phone: form.emergency_contact_phone,
        emergency_contact_relation: form.emergency_contact_relation,
      }),
    onSuccess: () => {
      toast.success("Sog'liq profili saqlandi");
      setEditing(false);
      qc.invalidateQueries({ queryKey: ["health-profile"] });
    },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  if (editing) {
    return (
      <div className="bg-white rounded-2xl border p-5 space-y-3">
        <p className="font-semibold text-gray-900">Sog'liq profilini tahrirlash</p>

        <select
          value={form.blood_group}
          onChange={(e) => setForm({ ...form, blood_group: e.target.value })}
          className="ds-input"
        >
          <option value="">Qon guruhi tanlanmagan</option>
          {BLOOD_GROUPS.map((b) => (
            <option key={b} value={b}>{b}</option>
          ))}
        </select>

        <Field label="Allergiyalar (vergul bilan)" value={form.allergies} onChange={(v) => setForm({ ...form, allergies: v })} />
        <Field label="Surunkali kasalliklar" value={form.chronic_conditions} onChange={(v) => setForm({ ...form, chronic_conditions: v })} />
        <Field label="Shifokor tavsiyasi" value={form.doctor_recommendation} onChange={(v) => setForm({ ...form, doctor_recommendation: v })} />
        <Field label="Ruxsat etilgan dorilar" value={form.allowed_medications} onChange={(v) => setForm({ ...form, allowed_medications: v })} />
        <Field label="Taqiqlangan dorilar" value={form.forbidden_medications} onChange={(v) => setForm({ ...form, forbidden_medications: v })} />

        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input
            type="checkbox"
            checked={form.has_medical_certificate}
            onChange={(e) => setForm({ ...form, has_medical_certificate: e.target.checked })}
          />
          Tibbiy ma'lumotnoma mavjud
        </label>
        {form.has_medical_certificate && (
          <div>
            <label className="text-xs text-gray-500">Amal qilish muddati</label>
            <input
              type="date"
              value={form.certificate_valid_until ?? ""}
              onChange={(e) => setForm({ ...form, certificate_valid_until: e.target.value })}
              className="ds-input"
            />
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Field label="Favqulodda kontakt" value={form.emergency_contact_name} onChange={(v) => setForm({ ...form, emergency_contact_name: v })} />
          <Field label="Telefon" value={form.emergency_contact_phone} onChange={(v) => setForm({ ...form, emergency_contact_phone: v })} />
          <Field label="Kim bo'ladi" value={form.emergency_contact_relation} onChange={(v) => setForm({ ...form, emergency_contact_relation: v })} />
        </div>

        <div className="flex gap-2 pt-2">
          <button onClick={() => save.mutate()} disabled={save.isPending} className="btn-primary">
            {save.isPending ? "Saqlanmoqda..." : "Saqlash"}
          </button>
          <button onClick={() => { setForm(profile); setEditing(false); }} className="btn-secondary">
            Bekor qilish
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border p-5">
      <div className="flex items-center justify-between mb-3">
        <p className="font-semibold text-gray-900">🩺 Sog'liq profili</p>
        <button onClick={() => setEditing(true)} className="text-sm text-blue-600 hover:underline">
          Tahrirlash
        </button>
      </div>

      <Row label="Qon guruhi" value={profile.blood_group_display || "—"} />
      <Row
        label="Allergiyalar"
        value={
          profile.allergy_list.length === 0 ? "—" : (
            <div className="flex flex-wrap gap-1 justify-end">
              {profile.allergy_list.map((a) => (
                <span key={a} className="text-xs bg-amber-50 text-amber-700 px-2 py-0.5 rounded-full">{a}</span>
              ))}
            </div>
          )
        }
      />
      <Row label="Surunkali kasalliklar" value={profile.chronic_conditions || "—"} />
      <Row label="Shifokor tavsiyasi" value={profile.doctor_recommendation || "—"} />
      <Row label="Taqiqlangan dorilar" value={profile.forbidden_medications || "—"} />
      <Row
        label="Tibbiy ma'lumotnoma"
        value={
          !profile.has_medical_certificate ? (
            <span className="text-red-600">Yo'q</span>
          ) : profile.certificate_is_expired ? (
            <span className="text-red-600">Muddati o'tgan ({profile.certificate_valid_until})</span>
          ) : (
            <span className="text-green-600">{profile.certificate_valid_until} gacha</span>
          )
        }
      />
      <Row
        label="Favqulodda kontakt"
        value={
          profile.emergency_contact_name
            ? `${profile.emergency_contact_name} · ${profile.emergency_contact_phone}${profile.emergency_contact_relation ? ` (${profile.emergency_contact_relation})` : ""}`
            : "—"
        }
      />
    </div>
  );
}

function MedicationsCard({ childId, orders }: { childId: number; orders: MedicationOrder[] }) {
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const invalidate = () => qc.invalidateQueries({ queryKey: ["medications", childId] });

  const activate = useMutation({
    mutationFn: (id: number) => api.post(`/medical/medications/${id}/activate/`),
    onSuccess: () => { toast.success("Tayinlov faollashtirildi"); invalidate(); },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  const administer = useMutation({
    mutationFn: ({ id, dose }: { id: number; dose: string }) =>
      api.post(`/medical/medications/${id}/administer/`, { dose_given: dose }),
    onSuccess: () => { toast.success("Dori berildi, ota-onaga xabar yuborildi"); invalidate(); },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  const cancel = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) =>
      api.post(`/medical/medications/${id}/cancel/`, { reason }),
    onSuccess: () => { toast.success("Bekor qilindi"); invalidate(); },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  return (
    <div className="bg-white rounded-2xl border p-5">
      <div className="flex items-center justify-between mb-3">
        <p className="font-semibold text-gray-900">💊 Dori tayinlovlari</p>
        <button onClick={() => setAdding(!adding)} className="text-sm text-blue-600 hover:underline">
          {adding ? "Yopish" : "Yangi tayinlov"}
        </button>
      </div>

      {adding && <NewOrderForm childId={childId} onDone={() => { setAdding(false); invalidate(); }} />}

      {orders.length === 0 ? (
        <p className="text-sm text-gray-400 py-4 text-center">Tayinlov yo'q</p>
      ) : (
        <div className="space-y-3">
          {orders.map((o) => {
            const st = MED_STATUS[o.status] ?? { label: o.status_display, cls: "bg-gray-100 text-gray-600" };
            return (
              <div key={o.id} className="border border-gray-100 rounded-xl p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-gray-900 text-sm">
                      {o.medication_name} · {o.dosage}
                    </p>
                    <p className="text-xs text-gray-400">
                      {o.start_date} — {o.end_date}
                      {o.schedule_note && ` · ${o.schedule_note}`}
                    </p>
                    <p className="text-xs mt-1">
                      <span className={o.parent_consent ? "text-green-600" : "text-amber-600"}>
                        {o.parent_consent ? "✓ Ota-ona roziligi bor" : "⚠ Ota-ona roziligi yo'q"}
                      </span>
                      {!o.doctor_document_note && <span className="text-amber-600"> · ⚠ Shifokor hujjati yo'q</span>}
                    </p>
                    {o.cancel_reason && (
                      <p className="text-xs text-red-600 mt-1">Sabab: {o.cancel_reason}</p>
                    )}
                  </div>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium shrink-0 ${st.cls}`}>
                    {st.label}
                  </span>
                </div>

                {o.administrations.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-gray-50">
                    <p className="text-[11px] text-gray-400 mb-1">Berilgan:</p>
                    {o.administrations.map((a) => (
                      <p key={a.id} className="text-xs text-gray-600">
                        {new Date(a.given_at).toLocaleString("uz-UZ")} — {a.dose_given} ({a.given_by_name})
                      </p>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-2 mt-3">
                  {o.status === "PENDING" && (
                    <button onClick={() => activate.mutate(o.id)} className="btn-secondary text-xs py-1.5">
                      Faollashtirish
                    </button>
                  )}
                  {o.status === "ACTIVE" && (
                    <button
                      onClick={() => administer.mutate({ id: o.id, dose: o.dosage })}
                      className="btn-primary text-xs py-1.5"
                    >
                      Dori berildi
                    </button>
                  )}
                  {(o.status === "PENDING" || o.status === "ACTIVE") && (
                    <button
                      onClick={() => {
                        const reason = window.prompt("Bekor qilish sababi:");
                        if (reason?.trim()) cancel.mutate({ id: o.id, reason });
                      }}
                      className="text-xs text-red-500 hover:text-red-700 px-2"
                    >
                      Bekor qilish
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function NewOrderForm({ childId, onDone }: { childId: number; onDone: () => void }) {
  const [f, setF] = useState({ medication_name: "", dosage: "", schedule_note: "", start_date: "", end_date: "", doctor_document_note: "" });

  const { user } = useAuthStore();

  const create = useMutation({
    mutationFn: () => api.post("/medical/medications/", { ...f, student: childId, responsible: user?.id }),
    onSuccess: () => { toast.success("Tayinlov yaratildi"); onDone(); },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  const valid = f.medication_name.trim() && f.dosage.trim() && f.start_date && f.end_date && user?.id;

  return (
    <div className="border border-gray-100 rounded-xl p-3 mb-4 space-y-2">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        <input value={f.medication_name} onChange={(e) => setF({ ...f, medication_name: e.target.value })} placeholder="Dori nomi" className="ds-input" />
        <input value={f.dosage} onChange={(e) => setF({ ...f, dosage: e.target.value })} placeholder="Doza (masalan 5 ml)" className="ds-input" />
        <input value={f.start_date} onChange={(e) => setF({ ...f, start_date: e.target.value })} type="date" className="ds-input" />
        <input value={f.end_date} onChange={(e) => setF({ ...f, end_date: e.target.value })} type="date" className="ds-input" />
      </div>
      <input value={f.schedule_note} onChange={(e) => setF({ ...f, schedule_note: e.target.value })} placeholder="Berish jadvali (kuniga 2 marta...)" className="ds-input w-full" />
      <input value={f.doctor_document_note} onChange={(e) => setF({ ...f, doctor_document_note: e.target.value })} placeholder="Shifokor hujjati (spravka raqami)" className="ds-input w-full" />
      <p className="text-xs text-gray-400">
        Faollashtirish uchun ota-ona roziligi va shifokor hujjati kerak.
      </p>
      <button onClick={() => create.mutate()} disabled={!valid || create.isPending} className="btn-primary disabled:opacity-40">
        {create.isPending ? "Saqlanmoqda..." : "Yaratish"}
      </button>
    </div>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label className="text-xs text-gray-500">{label}</label>
      <input value={value ?? ""} onChange={(e) => onChange(e.target.value)} className="ds-input w-full" />
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between items-start gap-4 py-2.5 border-b border-gray-100 last:border-0">
      <span className="text-sm text-gray-500 shrink-0">{label}</span>
      <span className="text-sm font-medium text-gray-900 text-right">{value}</span>
    </div>
  );
}
