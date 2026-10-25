import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { History, UserPlus, AlertTriangle, Check } from "lucide-react";
import toast from "react-hot-toast";

import { api } from "@/api/axios";
import { extractApiError } from "@/api/errors";
import { Button } from "@/components/ui";
import SearchableSelect from "@/components/ui/SearchableSelect";
import { phoneDisplay } from "@/lib/phone";


export type ResponsibilityRole = "STUDENT_PARENT" | "GROUP_TEACHER" | "GROUP_ASSISTANT" | "BRANCH_MANAGER";

type Assignment = {
  id: number;
  role: ResponsibilityRole;
  role_display: string;
  person_name: string;
  person_phone: string | null;
  start_date: string;
  end_date: string | null;
  is_active: boolean;
  reason: string;
  end_reason: string;
  created_by_name: string | null;
  ended_by_name: string | null;
  created_at: string;
};

type PersonOption = { value: string; label: string };

type Props = {
  /** API resurs yo'li — masalan "students" yoki "groups" */
  resource: "students" | "groups";
  subjectId: number | string;
  /** Bu obyekt uchun tayinlash mumkin bo'lgan rollar */
  roles: { value: ResponsibilityRole; label: string }[];
  /** Tanlash uchun shaxslar ro'yxati (rolga qarab) */
  peopleFor: (role: ResponsibilityRole) => PersonOption[];
  canEdit?: boolean;
  /** Tashqi Card sarlavhasi bo'lsa, ichki sarlavhani yashirish */
  showHeading?: boolean;
};

const fmtDate = (d: string) => new Date(d).toLocaleDateString("uz-UZ", { day: "2-digit", month: "short", year: "numeric" });

const today = () => new Date().toISOString().slice(0, 10);

export function ResponsibilityHistory({ resource, subjectId, roles, peopleFor, canEdit = true, showHeading = true }: Props) {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [role, setRole] = useState<ResponsibilityRole>(roles[0]?.value);
  const [personId, setPersonId] = useState("");
  const [startDate, setStartDate] = useState(today());
  const [reason, setReason] = useState("");

  const key = ["responsibility", resource, subjectId];
  const { data: history = [], isLoading } = useQuery<Assignment[]>({
    queryKey: key,
    queryFn: () => api.get(`/${resource}/${subjectId}/responsibility/`).then((r: { data: unknown }) => r.data as never),
    enabled: !!subjectId,
  });

  // Tayinlashdan oldingi ogohlantirishlar
  const { data: check } = useQuery<{
    is_past: boolean;
    current: { person_name: string; start_date: string } | null;
    starts_before_current: boolean;
  }>({
    queryKey: [...key, "check", role, startDate],
    queryFn: () =>
      api.get(`/${resource}/${subjectId}/responsibility-check/`, { params: { role, start_date: startDate } }).then((r: { data: unknown }) => r.data as never),
    enabled: showForm && !!startDate && !!role,
  });

  const assign = useMutation({
    mutationFn: () =>
      api.post(`/${resource}/${subjectId}/responsibility-assign/`, {
        role,
        person_id: Number(personId),
        start_date: startDate,
        reason,
      }),
    onSuccess: () => {
      toast.success("Yangi mas'ul tayinlandi. Avvalgi davr yopildi.");
      setShowForm(false);
      setPersonId("");
      setReason("");
      qc.invalidateQueries({ queryKey: key });
      qc.invalidateQueries({ queryKey: [resource === "students" ? "child" : "group", String(subjectId)] });
      qc.invalidateQueries({ queryKey: [resource] });
    },
    onError: (e) => toast.error(extractApiError(e)),
  });

  const people = peopleFor(role);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          {showHeading && (
            <h3 className="font-semibold text-[color:var(--text-primary)] flex items-center gap-2">
              <History className="w-4 h-4 text-gray-400" /> Mas'ullar tarixi
            </h3>
          )}
          <p className="text-xs text-gray-400 mt-0.5">
            Yozuvlar o'chirilmaydi — mas'ul o'zgarganda avvalgi davr yopiladi va yangisi ochiladi.
          </p>
        </div>
        {canEdit && !showForm && (
          <Button variant="secondary" icon={<UserPlus className="w-4 h-4" />} onClick={() => setShowForm(true)}>
            Mas'ulni o'zgartirish
          </Button>
        )}
      </div>

      {showForm && (
        <div className="rounded-xl border border-gray-200 dark:border-white/10 p-4 space-y-3 bg-[var(--surface-muted,transparent)]">
          <div className="grid gap-3 sm:grid-cols-2">
            {roles.length > 1 && (
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Rol</label>
                <SearchableSelect
                  variant="filled"
                  allowEmpty={false}
                  value={role}
                  onChange={(v: string) => { setRole(v as ResponsibilityRole); setPersonId(""); }}
                  options={roles}
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Yangi mas'ul</label>
              <SearchableSelect
                variant="filled"
                value={personId}
                onChange={setPersonId}
                placeholder="Tanlang…"
                options={people}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Qaysi sanadan</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full h-10 border border-gray-200 dark:border-white/10 rounded-lg px-3 text-sm bg-transparent focus:outline-none focus:ring-2 focus:ring-primary-500/30"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-gray-500 mb-1">Sabab</label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Masalan: tarbiyachi ta'tilga chiqdi"
                className="w-full h-10 border border-gray-200 dark:border-white/10 rounded-lg px-3 text-sm bg-transparent focus:outline-none focus:ring-2 focus:ring-primary-500/30"
              />
            </div>
          </div>

          {check?.current && (
            <p className="text-xs text-gray-500">
              Joriy mas'ul: <span className="font-medium">{check.current.person_name}</span> ({fmtDate(check.current.start_date)} dan).
              Uning davri <span className="font-medium">{fmtDate(startDate)} dan bir kun oldin</span> yopiladi.
            </p>
          )}
          {check?.is_past && (
            <p className="text-xs rounded-lg border border-amber-200 bg-amber-50 text-amber-800 px-3 py-2 flex gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              O'tgan sana tanlandi — bu o'sha davrdagi hisobot va javobgarlikni o'zgartiradi.
            </p>
          )}
          {check?.starts_before_current && (
            <p className="text-xs rounded-lg border border-red-200 bg-red-50 text-red-700 px-3 py-2 flex gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              Sana joriy mas'ul davri boshlanishidan oldin — davrlar kesishadi, saqlab bo'lmaydi.
            </p>
          )}

          <div className="flex gap-2 pt-1">
            <Button
              onClick={() => assign.mutate()}
              disabled={!personId || !startDate || assign.isPending || check?.starts_before_current}
              icon={<Check className="w-4 h-4" />}
            >
              {assign.isPending ? "Saqlanmoqda…" : "Tayinlash"}
            </Button>
            <Button variant="secondary" onClick={() => setShowForm(false)}>Bekor qilish</Button>
          </div>
        </div>
      )}

      {isLoading ? (
        <p className="text-sm text-gray-400">Yuklanmoqda…</p>
      ) : history.length === 0 ? (
        <p className="text-sm text-gray-400">Mas'ullik tarixi hali yozilmagan.</p>
      ) : (
        <ol className="relative border-l border-gray-200 dark:border-white/10 ml-2 space-y-4">
          {history.map((a) => (
            <li key={a.id} className="ml-4">
              <span
                className={`absolute -left-[5px] w-2.5 h-2.5 rounded-full mt-1.5 ${a.is_active ? "bg-green-500" : "bg-gray-300 dark:bg-white/20"}`}
              />
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="font-medium text-[color:var(--text-primary)]">{a.person_name}</span>
                <span className="text-[11px] px-1.5 py-0.5 rounded-md bg-gray-100 dark:bg-white/10 text-gray-600 dark:text-gray-300">
                  {a.role_display}
                </span>
                {a.is_active && (
                  <span className="text-[11px] px-1.5 py-0.5 rounded-md bg-green-100 text-green-700">Joriy</span>
                )}
              </div>
              <p className="text-xs text-gray-500 mt-0.5 tabular-nums">
                {fmtDate(a.start_date)} — {a.end_date ? fmtDate(a.end_date) : "hozirgacha"}
                {a.person_phone && <span className="text-gray-400"> · {phoneDisplay(a.person_phone)}</span>}
              </p>
              {(a.reason || a.end_reason) && (
                <p className="text-xs text-gray-400 mt-0.5">{a.end_reason || a.reason}</p>
              )}
              {a.created_by_name && (
                <p className="text-[11px] text-gray-400 mt-0.5">Tayinlagan: {a.created_by_name}</p>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
