/**
 * §6.4 Bola qo'shish jarayoni — 4 qadamli sehrgar.
 *   1. Asosiy ma'lumot
 *   2. Ota-ona / vasiyni topish yoki yaratish  (§8.1 dublikat aniqlash)
 *   3. Filial va guruh
 *   4. Tarif, chegirma va boshlanish sanasi
 */

import { useState, useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/axios";
import { extractApiError } from "@/api/errors";
import toast from "react-hot-toast";
import SearchableSelect from "@/components/ui/SearchableSelect";
import { ClearIcon, PhoneInput } from "@/components/ui";

interface Branch { id: number; name: string }
interface Group { id: number; name: string; branch: number; monthly_fee?: number }
interface ParentRow {
  id: number;
  full_name: string;
  phone: string;
  secondary_phone: string;
  children_count: number;
}

interface Props {
  onClose: () => void;
  onCreated: (student?: { id: number; full_name: string }) => void;
}

const STEPS = ["Asosiy ma'lumot", "Ota-ona", "Filial va guruh", "Tarif"] as const;

// Magic UX #17 — draft-recovery: sehrgar holati localStorage'ga saqlanadi.
const DRAFT_KEY = "wizard:addchild:v1";
function loadDraft(): any | null { try { return JSON.parse(localStorage.getItem(DRAFT_KEY) || "null"); } catch { return null; } }
function clearDraft() { try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ } }

const emptyChild = {
  first_name: "", last_name: "", middle_name: "",
  birth_date: "", gender: "M", phone: "",
};
const emptyParent = { full_name: "", phone: "", secondary_phone: "", address: "" };
const emptyEnroll = {
  branch: "", group: "", status: "ACTIVE",
  discount_percent: "0", scholarship_amount: "0",
  enrollment_date: new Date().toISOString().split("T")[0],
};

export default function AddChildWizard({ onClose, onCreated }: Props) {
  const qc = useQueryClient();
  const [step, setStep] = useState(0);

  const [child, setChild] = useState(emptyChild);
  const [enroll, setEnroll] = useState(emptyEnroll);

  // Ota-ona: mavjudni tanlash yoki yangi yaratish
  const [parentMode, setParentMode] = useState<"search" | "new">("search");
  const [parentQuery, setParentQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [selectedParent, setSelectedParent] = useState<ParentRow | null>(null);
  const [newParent, setNewParent] = useState(emptyParent);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  // #17 — draft: qayta ochilganda yarim qolgan ma'lumotni tiklash taklifi
  const [showResume, setShowResume] = useState<boolean>(() => !!loadDraft());
  const dirty = !!(child.first_name || child.last_name || child.middle_name || newParent.full_name || newParent.phone || selectedParent || enroll.branch || enroll.group);

  function applyDraft() {
    const d = loadDraft();
    if (!d) { setShowResume(false); return; }
    if (d.child) setChild(d.child);
    if (d.enroll) setEnroll(d.enroll);
    if (d.parentMode) setParentMode(d.parentMode);
    if (d.newParent) setNewParent(d.newParent);
    if (d.selectedParent) setSelectedParent(d.selectedParent);
    if (typeof d.step === "number") setStep(d.step);
    setShowResume(false);
  }
  function discardDraft() { clearDraft(); setShowResume(false); }

  // Avtosaqlash (debounced) — faqat foydalanuvchi biror narsa kiritgach
  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => {
      try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ child, enroll, parentMode, newParent, selectedParent, step })); } catch { /* ignore */ }
    }, 500);
    return () => clearTimeout(t);
  }, [child, enroll, parentMode, newParent, selectedParent, step, dirty]);

  // Tasodifan yopish/yangilashdan himoya
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  useEffect(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setDebouncedQuery(parentQuery.trim()), 350);
    return () => clearTimeout(timer.current);
  }, [parentQuery]);

  // Yangi ota-ona telefoni bo'yicha dublikat tekshiruvi (§8.1)
  const [dupCheck, setDupCheck] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDupCheck(newParent.phone.trim()), 400);
    return () => clearTimeout(t);
  }, [newParent.phone]);

  const { data: foundParents = [], isFetching: searching } = useQuery<ParentRow[]>({
    queryKey: ["parents-search", debouncedQuery],
    queryFn: () => api.get(`/parents/?search=${encodeURIComponent(debouncedQuery)}`).then((r) => r.data.results ?? r.data),
    enabled: parentMode === "search" && debouncedQuery.length >= 2,
  });

  const { data: duplicates = [] } = useQuery<ParentRow[]>({
    queryKey: ["parents-dup", dupCheck],
    queryFn: () => api.get(`/parents/?search=${encodeURIComponent(dupCheck)}`).then((r) => r.data.results ?? r.data),
    enabled: parentMode === "new" && dupCheck.length >= 5,
  });

  const { data: branches = [] } = useQuery<Branch[]>({
    queryKey: ["branches-list"],
    queryFn: () => api.get("/branches/?page_size=100").then((r) => r.data.results ?? r.data),
  });

  const { data: groups = [] } = useQuery<Group[]>({
    queryKey: ["groups-wizard", enroll.branch],
    queryFn: () =>
      api.get(`/groups/?status=ACTIVE&page_size=100${enroll.branch ? `&branch=${enroll.branch}` : ""}`)
        .then((r) => r.data.results ?? r.data),
    enabled: step >= 2,
  });

  const chosenGroup = groups.find((g) => g.id === Number(enroll.group));

  const createMutation = useMutation({
    mutationFn: async () => {
      // 1) Ota-ona: mavjudni ishlatamiz yoki yangisini yaratamiz
      let parentId = selectedParent?.id ?? null;
      if (parentMode === "new") {
        const res = await api.post("/parents/", {
          full_name: newParent.full_name,
          phone: newParent.phone,
          secondary_phone: newParent.secondary_phone || "",
          address: newParent.address || "",
        });
        parentId = res.data.id;
      }

      // 2) Bola
      // Diqqat: phone/middle_name — CharField(blank=True), null QABUL QILMAYDI.
      return api.post("/students/", {
        first_name: child.first_name.trim(),
        last_name: child.last_name.trim(),
        middle_name: child.middle_name.trim(),
        birth_date: child.birth_date || null,
        gender: child.gender,
        phone: child.phone.trim(),
        parent: parentId,
        branch: enroll.branch ? Number(enroll.branch) : null,
        group: enroll.group ? Number(enroll.group) : null,
        status: enroll.status,
        discount_percent: Number(enroll.discount_percent) || 0,
        scholarship_amount: Number(enroll.scholarship_amount) || 0,
        enrollment_date: enroll.enrollment_date,
      });
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["students"] });
      qc.invalidateQueries({ queryKey: ["students-stats"] });
      clearDraft();
      onCreated(res?.data);
    },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  // ── Qadam validatsiyasi ──
  const stepValid = [
    child.first_name.trim() && child.last_name.trim(),
    parentMode === "search" ? !!selectedParent : newParent.full_name.trim() && newParent.phone.trim(),
    !!enroll.branch,
    !!enroll.enrollment_date,
  ][step];

  const isLast = step === STEPS.length - 1;

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-2xl shadow-xl max-h-[92vh] overflow-y-auto animate-slide-up">
        {/* Header + qadamlar */}
        <div className="px-6 py-4 border-b sticky top-0 bg-white z-10">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-bold text-gray-900">Yangi bola qo'shish</h2>
            <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl leading-none">✕</button>
          </div>
          <div className="flex items-center gap-1">
            {STEPS.map((s, i) => (
              <div key={s} className="flex-1 flex items-center gap-1">
                <div
                  className={`flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${
                    i === step ? "text-blue-700" : i < step ? "text-green-700" : "text-gray-400"
                  }`}
                >
                  <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                    i === step ? "bg-blue-600 text-white" : i < step ? "bg-green-500 text-white" : "bg-gray-200 text-gray-500"
                  }`}>
                    {i < step ? "✓" : i + 1}
                  </span>
                  <span className="hidden sm:inline">{s}</span>
                </div>
                {i < STEPS.length - 1 && <div className={`h-px flex-1 ${i < step ? "bg-green-400" : "bg-gray-200"}`} />}
              </div>
            ))}
          </div>
        </div>

        {showResume && (
          <div className="mx-6 mt-4 flex items-center gap-3 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-sm animate-fade-in">
            <span className="text-amber-800 flex-1">Yarim qolgan ma'lumot topildi — davom etasizmi?</span>
            <button onClick={applyDraft} className="text-primary-700 font-semibold hover:underline">Davom etish</button>
            <button onClick={discardDraft} className="text-gray-400 hover:text-gray-600 inline-flex items-center gap-1"><ClearIcon className="w-3.5 h-3.5" /> Tozalash</button>
          </div>
        )}

        <div className="p-6 space-y-4">
          {/* ===== 1. ASOSIY ===== */}
          {step === 0 && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="Ism" required>
                  <input className="ds-input" value={child.first_name} onChange={(e) => setChild({ ...child, first_name: e.target.value })} />
                </Field>
                <Field label="Familiya" required>
                  <input className="ds-input" value={child.last_name} onChange={(e) => setChild({ ...child, last_name: e.target.value })} />
                </Field>
              </div>
              <Field label="Otasining ismi">
                <input className="ds-input" value={child.middle_name} onChange={(e) => setChild({ ...child, middle_name: e.target.value })} />
              </Field>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Field label="Tug'ilgan sana">
                  <input type="date" className="ds-input" value={child.birth_date} onChange={(e) => setChild({ ...child, birth_date: e.target.value })} />
                </Field>
                <Field label="Jinsi">
                  <SearchableSelect variant="filled" allowEmpty={false} value={child.gender} onChange={(v) => setChild({ ...child, gender: v })} options={[{ value: "M", label: "O'g'il" }, { value: "F", label: "Qiz" }]} />
                </Field>
                <Field label="Telefon">
                  <PhoneInput value={child.phone} onChange={(v) => setChild({ ...child, phone: v })} />
                </Field>
              </div>
            </>
          )}

          {/* ===== 2. OTA-ONA ===== */}
          {step === 1 && (
            <>
              <div className="flex gap-2 mb-2">
                <button
                  onClick={() => { setParentMode("search"); }}
                  className={`filter-btn ${parentMode === "search" ? "active" : ""}`}
                >
                  Mavjud ota-onani topish
                </button>
                <button
                  onClick={() => { setParentMode("new"); setSelectedParent(null); }}
                  className={`filter-btn ${parentMode === "new" ? "active" : ""}`}
                >
                  Yangi ota-ona
                </button>
              </div>

              {parentMode === "search" ? (
                <>
                  <Field label="Ism yoki telefon bo'yicha qidirish">
                    <input
                      className="ds-input"
                      placeholder="Kamida 2 belgi..."
                      value={parentQuery}
                      onChange={(e) => setParentQuery(e.target.value)}
                    />
                  </Field>

                  {selectedParent ? (
                    <div className="bg-green-50 border border-green-200 rounded-xl p-3 flex items-center justify-between">
                      <div>
                        <p className="font-semibold text-gray-900">{selectedParent.full_name}</p>
                        <p className="text-xs text-gray-500">{selectedParent.phone} · {selectedParent.children_count} farzand</p>
                      </div>
                      <button onClick={() => setSelectedParent(null)} className="text-xs text-blue-600 hover:underline">
                        Boshqasini tanlash
                      </button>
                    </div>
                  ) : debouncedQuery.length < 2 ? (
                    <p className="text-sm text-gray-400 text-center py-4">Qidirish uchun kamida 2 belgi kiriting</p>
                  ) : searching ? (
                    <p className="text-sm text-gray-400 text-center py-4">Qidirilmoqda...</p>
                  ) : foundParents.length === 0 ? (
                    <div className="text-center py-4">
                      <p className="text-sm text-gray-400 mb-2">Topilmadi</p>
                      <button onClick={() => setParentMode("new")} className="text-sm text-blue-600 hover:underline">
                        Yangi ota-ona yaratish →
                      </button>
                    </div>
                  ) : (
                    <div className="border border-gray-200 rounded-xl divide-y max-h-56 overflow-y-auto">
                      {foundParents.map((p) => (
                        <button
                          key={p.id}
                          onClick={() => setSelectedParent(p)}
                          className="w-full text-left px-3 py-2.5 hover:bg-blue-50 transition-colors"
                        >
                          <p className="text-sm font-medium text-gray-900">{p.full_name}</p>
                          <p className="text-xs text-gray-400">{p.phone} · {p.children_count} farzand</p>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Field label="F.I.Sh." required>
                      <input className="ds-input" value={newParent.full_name} onChange={(e) => setNewParent({ ...newParent, full_name: e.target.value })} />
                    </Field>
                    <Field label="Telefon" required>
                      <PhoneInput value={newParent.phone} onChange={(v) => setNewParent({ ...newParent, phone: v })} />
                    </Field>
                  </div>

                  {/* §8.1 dublikat aniqlash */}
                  {duplicates.length > 0 && (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
                      <p className="text-xs font-semibold text-amber-800 mb-1.5">
                        Shu telefon bilan mavjud profil topildi — yangi yaratish o'rniga bog'lang:
                      </p>
                      {duplicates.slice(0, 3).map((p) => (
                        <button
                          key={p.id}
                          onClick={() => { setSelectedParent(p); setParentMode("search"); setParentQuery(p.phone); }}
                          className="block w-full text-left text-sm text-amber-900 hover:underline py-0.5"
                        >
                          {p.full_name} — {p.phone} ({p.children_count} farzand)
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Field label="Qo'shimcha telefon">
                      <PhoneInput value={newParent.secondary_phone} onChange={(v) => setNewParent({ ...newParent, secondary_phone: v })} />
                    </Field>
                    <Field label="Manzil">
                      <input className="ds-input" value={newParent.address} onChange={(e) => setNewParent({ ...newParent, address: e.target.value })} />
                    </Field>
                  </div>
                </>
              )}
            </>
          )}

          {/* ===== 3. FILIAL VA GURUH ===== */}
          {step === 2 && (
            <>
              <Field label="Filial" required>
                <SearchableSelect
                  value={enroll.branch}
                  onChange={(v) => setEnroll({ ...enroll, branch: v, group: "" })}
                  placeholder="Filial tanlang"
                  emptyLabel="— Filial tanlang —"
                  options={branches.map((b) => ({ value: String(b.id), label: b.name }))}
                />
              </Field>
              <Field label="Guruh">
                <SearchableSelect
                  value={enroll.group}
                  onChange={(v) => setEnroll({ ...enroll, group: v })}
                  placeholder="Guruh tanlang (ixtiyoriy)"
                  emptyLabel="— Guruhsiz —"
                  options={groups.map((g) => ({ value: String(g.id), label: g.name }))}
                />
              </Field>
              {chosenGroup?.monthly_fee !== undefined && (
                <p className="text-xs text-gray-500 bg-gray-50 rounded-lg px-3 py-2">
                  Guruh oylik to'lovi: <b>{new Intl.NumberFormat("uz-UZ").format(chosenGroup.monthly_fee)} so'm</b>
                </p>
              )}
              <Field label="Holat">
                <SearchableSelect variant="filled" allowEmpty={false} value={enroll.status} onChange={(v) => setEnroll({ ...enroll, status: v })} options={[{ value: "ACTIVE", label: "Faol" }, { value: "TRIAL", label: "Sinov davrida" }, { value: "PAUSED", label: "Vaqtincha to'xtatilgan" }]} />
              </Field>
            </>
          )}

          {/* ===== 4. TARIF ===== */}
          {step === 3 && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="Chegirma (%)">
                  <input type="number" min="0" max="100" className="ds-input" value={enroll.discount_percent}
                    onChange={(e) => setEnroll({ ...enroll, discount_percent: e.target.value })} />
                </Field>
                <Field label="Stipendiya (so'm/oy)">
                  <input type="number" min="0" className="ds-input" value={enroll.scholarship_amount}
                    onChange={(e) => setEnroll({ ...enroll, scholarship_amount: e.target.value })} />
                </Field>
              </div>
              <Field label="Qabul sanasi" required>
                <input type="date" className="ds-input" value={enroll.enrollment_date}
                  onChange={(e) => setEnroll({ ...enroll, enrollment_date: e.target.value })} />
              </Field>

              {/* Xulosa */}
              <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 text-sm space-y-1">
                <p className="font-semibold text-gray-900 mb-2">Tekshiring</p>
                <p><span className="text-gray-500">Bola:</span> {child.last_name} {child.first_name}</p>
                <p><span className="text-gray-500">Ota-ona:</span> {parentMode === "new" ? `${newParent.full_name} (yangi)` : selectedParent?.full_name}</p>
                <p><span className="text-gray-500">Filial:</span> {branches.find((b) => String(b.id) === enroll.branch)?.name ?? "—"}</p>
                <p><span className="text-gray-500">Guruh:</span> {chosenGroup?.name ?? "Guruhsiz"}</p>
                <p><span className="text-gray-500">Chegirma:</span> {enroll.discount_percent}%</p>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t flex items-center justify-between gap-3 sticky bottom-0 bg-white">
          <button
            onClick={() => (step === 0 ? onClose() : setStep(step - 1))}
            className="btn-secondary"
          >
            {step === 0 ? "Bekor qilish" : "← Orqaga"}
          </button>
          <button
            onClick={() => (isLast ? createMutation.mutate() : setStep(step + 1))}
            disabled={!stepValid || createMutation.isPending}
            className="btn-primary"
          >
            {createMutation.isPending ? "Saqlanmoqda..." : isLast ? "Bolani qo'shish" : "Keyingi →"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, required, children }: { label: string; required?: boolean; children: ReactNode }) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1.5">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      {children}
    </div>
  );
}
