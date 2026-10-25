/**
 * §2.2 Tashkilotlar boshqaruvi.
 * Platforma admini: barcha tashkilotlar + foydalanish + yangi onboarding.
 * Oddiy egasi: faqat o'z tashkiloti va foydalanish holati.
 */

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { api } from "@/api/axios";
import { extractApiError } from "@/api/errors";
import { useAuthStore } from "@/store/authStore";
import { PhoneLink } from "@/components/ui";

interface Usage {
  branches: { used: number; limit: number };
  students: { used: number; limit: number };
  max_file_mb: number;
  plan: string;
}

interface Organization {
  id: number;
  name: string;
  slug: string;
  plan: string;
  plan_display: string;
  is_active: boolean;
  owner_phone: string;
  contact_email: string;
  max_branches: number;
  max_students: number;
  usage: Usage;
  created_at: string;
}

const PLANS = ["FREE", "STARTER", "PRO", "ENTERPRISE"];

function unwrap<T>(d: any): T[] {
  return Array.isArray(d) ? d : d?.results ?? [];
}

function UsageBar({ used, limit, label }: { used: number; limit: number; label: string }) {
  const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const danger = pct >= 90;
  return (
    <div>
      <div className="flex justify-between text-xs mb-1">
        <span className="text-gray-500">{label}</span>
        <span className={danger ? "text-red-600 font-medium" : "text-gray-700"}>{used} / {limit}</span>
      </div>
      <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${danger ? "bg-red-500" : "bg-blue-500"}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export default function OrganizationsPage() {
  const { user } = useAuthStore();
  const isPlatformAdmin = !!user?.is_platform_admin;
  const [showOnboard, setShowOnboard] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["organizations"],
    queryFn: () => api.get("/organizations/").then((r) => r.data),
  });
  const orgs = unwrap<Organization>(data);

  return (
    <div className="p-4 md:p-6">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-gray-900">Tashkilotlar</h1>
          <p className="text-gray-500 text-sm">
            {isPlatformAdmin ? "Barcha tashkilotlar va foydalanish" : "Tashkilotingiz va tarif holati"}
          </p>
        </div>
        {isPlatformAdmin && (
          <button onClick={() => setShowOnboard(true)} className="btn-primary">+ Yangi tashkilot</button>
        )}
      </div>

      {isLoading ? (
        <div className="h-40 bg-white rounded-2xl border animate-pulse" />
      ) : (
        <div className="space-y-3">
          {orgs.map((org) => (
            <div key={org.id} className="bg-white rounded-2xl border p-5">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h2 className="font-bold text-gray-900">{org.name}</h2>
                  <p className="text-xs text-gray-400 flex items-center gap-1.5">{org.slug} · {org.owner_phone ? <PhoneLink phone={org.owner_phone} /> : "—"}</p>
                </div>
                <span className="text-xs px-2.5 py-1 rounded-full font-medium bg-blue-50 text-blue-700">
                  {org.plan_display}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <UsageBar label="Filiallar" used={org.usage.branches.used} limit={org.usage.branches.limit} />
                <UsageBar label="Bolalar" used={org.usage.students.used} limit={org.usage.students.limit} />
              </div>
              {isPlatformAdmin && <PlanEditor org={org} />}
            </div>
          ))}
        </div>
      )}

      {showOnboard && <OnboardModal onClose={() => setShowOnboard(false)} />}
    </div>
  );
}

function PlanEditor({ org }: { org: Organization }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [f, setF] = useState({ plan: org.plan, max_branches: org.max_branches, max_students: org.max_students });

  const save = useMutation({
    mutationFn: () => api.patch(`/organizations/${org.id}/`, f),
    onSuccess: () => {
      toast.success("Yangilandi");
      setEditing(false);
      qc.invalidateQueries({ queryKey: ["organizations"] });
    },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  if (!editing) {
    return (
      <button onClick={() => setEditing(true)} className="text-xs text-blue-600 hover:underline mt-3">
        Tarif/limitlarni o'zgartirish
      </button>
    );
  }

  return (
    <div className="mt-4 pt-3 border-t flex flex-wrap items-end gap-2">
      <div>
        <label className="text-xs text-gray-500 block">Reja</label>
        <select value={f.plan} onChange={(e) => setF({ ...f, plan: e.target.value })} className="ds-input">
          {PLANS.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      </div>
      <div>
        <label className="text-xs text-gray-500 block">Maks filial</label>
        <input type="number" value={f.max_branches} onChange={(e) => setF({ ...f, max_branches: Number(e.target.value) })} className="ds-input w-24" />
      </div>
      <div>
        <label className="text-xs text-gray-500 block">Maks bola</label>
        <input type="number" value={f.max_students} onChange={(e) => setF({ ...f, max_students: Number(e.target.value) })} className="ds-input w-28" />
      </div>
      <button onClick={() => save.mutate()} disabled={save.isPending} className="btn-primary">Saqlash</button>
      <button onClick={() => setEditing(false)} className="btn-secondary">Bekor</button>
    </div>
  );
}

function OnboardModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState({
    name: "", plan: "STARTER", owner_phone: "", owner_first_name: "",
    owner_last_name: "", owner_password: "", first_branch_name: "", first_branch_address: "",
  });
  const [result, setResult] = useState<any>(null);

  const onboard = useMutation({
    mutationFn: () => api.post("/organizations/onboard/", f),
    onSuccess: (r) => {
      setResult(r.data);
      qc.invalidateQueries({ queryKey: ["organizations"] });
    },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  const valid = f.name && f.owner_phone && f.owner_first_name && f.owner_password.length >= 8 && f.first_branch_name;

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-lg p-5 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        {result ? (
          <div className="text-center">
            <p className="text-3xl mb-2">✅</p>
            <h3 className="font-bold text-gray-900 mb-1">Tashkilot yaratildi</h3>
            <p className="text-sm text-gray-600">{result.organization_name} ({result.slug})</p>
            <p className="text-xs text-gray-400 mt-1">Egasi telefoni orqali kira oladi</p>
            <button onClick={onClose} className="btn-primary w-full mt-4">Yopish</button>
          </div>
        ) : (
          <>
            <h3 className="font-bold text-gray-900 mb-4">Yangi tashkilot</h3>
            <div className="space-y-3">
              <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Tashkilot nomi" className="ds-input w-full" />
              <select value={f.plan} onChange={(e) => setF({ ...f, plan: e.target.value })} className="ds-input w-full">
                {PLANS.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input value={f.owner_first_name} onChange={(e) => setF({ ...f, owner_first_name: e.target.value })} placeholder="Egasi ismi" className="ds-input" />
                <input value={f.owner_last_name} onChange={(e) => setF({ ...f, owner_last_name: e.target.value })} placeholder="Familiyasi" className="ds-input" />
              </div>
              <input value={f.owner_phone} onChange={(e) => setF({ ...f, owner_phone: e.target.value })} placeholder="Egasi telefoni (+998...)" className="ds-input w-full" />
              <input type="password" value={f.owner_password} onChange={(e) => setF({ ...f, owner_password: e.target.value })} placeholder="Parol (kamida 8 belgi)" className="ds-input w-full" />
              <input value={f.first_branch_name} onChange={(e) => setF({ ...f, first_branch_name: e.target.value })} placeholder="Birinchi filial nomi" className="ds-input w-full" />
              <input value={f.first_branch_address} onChange={(e) => setF({ ...f, first_branch_address: e.target.value })} placeholder="Filial manzili (ixtiyoriy)" className="ds-input w-full" />
            </div>
            <div className="flex gap-2 mt-4">
              <button onClick={() => onboard.mutate()} disabled={!valid || onboard.isPending} className="btn-primary flex-1 disabled:opacity-40">
                {onboard.isPending ? "Yaratilmoqda..." : "Tashkilot yaratish"}
              </button>
              <button onClick={onClose} className="btn-secondary">Bekor</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
