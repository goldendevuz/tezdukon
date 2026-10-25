import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ClipboardPaste, X, Check, AlertTriangle, ArrowLeft, Trash2, Loader2 } from "lucide-react";
import { api } from "@/api/axios";
import { extractApiError } from "@/api/errors";
import { Button } from "@/components/ui";
import { cn } from "@/lib/cmd";

/**
 * Magic UX #18 — Smart paste bulk enroll.
 * Excel/matndan yopishtirilgan (Ism Familiya, +998…) qatorlarni aniqlab,
 * jadval preview + validatsiya bilan ommaviy bola yaratadi.
 */
interface Branch { id: number; name: string }
interface Group { id: number; name: string; branch: number }
type RowStatus = "pending" | "ok" | "err";
interface Row { key: number; first_name: string; last_name: string; phone: string; status: RowStatus; error?: string }

const today = () => new Date().toISOString().split("T")[0];

function parse(text: string): Row[] {
  return text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((line, i) => {
    const pm = line.match(/\+?\d[\d\s\-()]{7,}\d/);
    let phone = pm ? pm[0].replace(/[^\d+]/g, "") : "";
    if (phone && !phone.startsWith("+")) {
      if (phone.startsWith("998")) phone = "+" + phone;
      else if (phone.length === 9) phone = "+998" + phone;
    }
    let namePart = pm ? line.replace(pm[0], "") : line;
    namePart = namePart.replace(/[,;\t]+/g, " ").trim();
    const w = namePart.split(/\s+/).filter(Boolean);
    return { key: i, first_name: w[0] || "", last_name: w.slice(1).join(" ") || "", phone, status: "pending" as RowStatus };
  });
}

export default function BulkEnroll({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [phase, setPhase] = useState<"input" | "preview">("input");
  const [text, setText] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [branch, setBranch] = useState("");
  const [group, setGroup] = useState("");
  const [creating, setCreating] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [finished, setFinished] = useState(false);

  const { data: branches = [] } = useQuery<Branch[]>({ queryKey: ["branches-list"], queryFn: () => api.get("/branches/?page_size=100").then((r) => r.data.results ?? r.data) });
  const { data: groups = [] } = useQuery<Group[]>({ queryKey: ["groups-filter-list", branch], queryFn: () => api.get(`/groups/?page_size=100${branch ? `&branch=${branch}` : ""}`).then((r) => r.data.results ?? r.data) });

  const phoneSeen = useMemo(() => {
    const m: Record<string, number> = {};
    rows.forEach((r) => { if (r.phone) m[r.phone] = (m[r.phone] || 0) + 1; });
    return m;
  }, [rows]);

  const validCount = rows.filter((r) => r.first_name.trim() && r.status !== "ok").length;
  const okCount = rows.filter((r) => r.status === "ok").length;
  const errCount = rows.filter((r) => r.status === "err").length;

  function analyze() { const r = parse(text); setRows(r); setPhase("preview"); }
  function editRow(key: number, field: keyof Row, value: string) { setRows((rs) => rs.map((r) => (r.key === key ? { ...r, [field]: value, status: "pending", error: undefined } : r))); }
  function removeRow(key: number) { setRows((rs) => rs.filter((r) => r.key !== key)); }

  async function createAll() {
    const todo = rows.filter((r) => r.status !== "ok");
    setCreating(true); setFinished(false); setProgress({ done: 0, total: todo.length });
    let done = 0;
    for (const r of todo) {
      if (!r.first_name.trim()) { setRows((rs) => rs.map((x) => (x.key === r.key ? { ...x, status: "err", error: "Ism yo'q" } : x))); done++; setProgress({ done, total: todo.length }); continue; }
      try {
        await api.post("/students/", {
          first_name: r.first_name.trim(), last_name: r.last_name.trim(), phone: r.phone.trim(),
          branch: branch ? Number(branch) : null, group: group ? Number(group) : null,
          status: "ACTIVE", enrollment_date: today(), source: "IMPORT",
        });
        setRows((rs) => rs.map((x) => (x.key === r.key ? { ...x, status: "ok", error: undefined } : x)));
      } catch (e: any) {
        setRows((rs) => rs.map((x) => (x.key === r.key ? { ...x, status: "err", error: extractApiError(e) } : x)));
      }
      done++; setProgress({ done, total: todo.length });
    }
    setCreating(false); setFinished(true);
    qc.invalidateQueries({ queryKey: ["students"] });
    qc.invalidateQueries({ queryKey: ["students-stats"] });
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-0 sm:p-4" onClick={() => !creating && onClose()}>
      <div className="bg-white w-full sm:max-w-3xl sm:rounded-2xl shadow-xl h-full sm:h-auto sm:max-h-[90vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4 border-b shrink-0">
          <div className="flex items-center gap-2">
            <ClipboardPaste className="w-5 h-5 text-primary-600" />
            <h2 className="font-semibold text-gray-900">Ro'yxatdan ommaviy qabul</h2>
          </div>
          <button onClick={() => !creating && onClose()} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
        </div>

        {phase === "input" ? (
          <div className="p-5 flex-1 overflow-y-auto flex flex-col">
            <p className="text-sm text-gray-500 mb-2">Har qatorga bitta bola — <b className="text-gray-700">Ism Familiya, +998…</b>. Excel yoki Word'dan to'g'ridan-to'g'ri yopishtiring (⌘V).</p>
            <textarea
              autoFocus value={text} onChange={(e) => setText(e.target.value)}
              placeholder={"Aliyev Botir, +998901234567\nKarimova Nilufar +998911112233\nSaidov Jasur\t998922223344"}
              className="w-full flex-1 min-h-[220px] border border-gray-200 rounded-xl px-3 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 resize-none"
            />
            <div className="flex justify-end gap-2 mt-4">
              <Button variant="secondary" onClick={onClose}>Bekor</Button>
              <Button disabled={!text.trim()} onClick={analyze}>Tahlil qilish →</Button>
            </div>
          </div>
        ) : (
          <>
            <div className="px-5 py-3 border-b bg-gray-50 flex flex-wrap items-center gap-2 shrink-0">
              <select value={branch} onChange={(e) => { setBranch(e.target.value); setGroup(""); }} disabled={creating} className="h-9 px-3 rounded-lg border border-gray-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/20">
                <option value="">Filialsiz</option>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <select value={group} onChange={(e) => setGroup(e.target.value)} disabled={creating} className="h-9 px-3 rounded-lg border border-gray-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/20">
                <option value="">Guruhsiz</option>{groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
              <span className="text-xs text-gray-500 ml-auto tabular-nums">
                {rows.length} qator{okCount > 0 && <> · <span className="text-green-600">{okCount} ✓</span></>}{errCount > 0 && <> · <span className="text-red-600">{errCount} ✗</span></>}
              </span>
            </div>

            {creating && (
              <div className="h-1 bg-gray-100 shrink-0"><div className="h-full bg-primary-500 transition-all" style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }} /></div>
            )}

            <div className="flex-1 overflow-y-auto">
              {rows.length === 0 ? (
                <div className="text-center py-12 text-gray-400 text-sm">Qator topilmadi</div>
              ) : (
                <table className="w-full text-sm">
                  <thead className="bg-white border-b sticky top-0"><tr className="text-[11px] font-semibold uppercase tracking-wide text-gray-400"><th className="w-8 px-3 py-2" /><th className="text-left px-3 py-2">Ism</th><th className="text-left px-3 py-2">Familiya</th><th className="text-left px-3 py-2">Telefon</th><th className="w-8" /></tr></thead>
                  <tbody>
                    {rows.map((r) => {
                      const noName = !r.first_name.trim();
                      const dup = r.phone && phoneSeen[r.phone] > 1;
                      return (
                        <tr key={r.key} className={cn("border-b border-gray-50", r.status === "ok" && "bg-green-50/50", r.status === "err" && "bg-red-50/40")}>
                          <td className="px-3 py-1.5 text-center">
                            {r.status === "ok" ? <Check className="w-4 h-4 text-green-600 inline" /> : r.status === "err" ? <AlertTriangle className="w-4 h-4 text-red-500 inline" /> : noName ? <AlertTriangle className="w-4 h-4 text-amber-500 inline" /> : dup ? <AlertTriangle className="w-4 h-4 text-amber-400 inline" /> : <span className="w-1.5 h-1.5 rounded-full bg-gray-300 inline-block" />}
                          </td>
                          <td className="px-2 py-1"><input value={r.first_name} disabled={creating || r.status === "ok"} onChange={(e) => editRow(r.key, "first_name", e.target.value)} className={cn("w-full h-8 px-2 rounded border bg-white text-sm outline-none focus:ring-2 focus:ring-primary-500/20", noName ? "border-amber-300" : "border-gray-200")} /></td>
                          <td className="px-2 py-1"><input value={r.last_name} disabled={creating || r.status === "ok"} onChange={(e) => editRow(r.key, "last_name", e.target.value)} className="w-full h-8 px-2 rounded border border-gray-200 bg-white text-sm outline-none focus:ring-2 focus:ring-primary-500/20" /></td>
                          <td className="px-2 py-1"><input value={r.phone} disabled={creating || r.status === "ok"} onChange={(e) => editRow(r.key, "phone", e.target.value)} placeholder="+998…" className={cn("w-full h-8 px-2 rounded border bg-white text-sm outline-none focus:ring-2 focus:ring-primary-500/20", dup ? "border-amber-300" : "border-gray-200")} />{r.error && <p className="text-[10px] text-red-500 mt-0.5">{r.error}</p>}</td>
                          <td className="px-2 py-1 text-center">{r.status !== "ok" && !creating && <button onClick={() => removeRow(r.key)} className="text-gray-300 hover:text-red-500"><Trash2 className="w-4 h-4" /></button>}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            <div className="px-5 py-3 border-t flex items-center gap-2 shrink-0">
              {!finished && <Button variant="ghost" onClick={() => setPhase("input")} disabled={creating} icon={<ArrowLeft className="w-4 h-4" />}>Orqaga</Button>}
              <div className="ml-auto flex items-center gap-2">
                {finished ? (
                  <>
                    <span className="text-sm text-gray-600"><span className="text-green-600 font-semibold">{okCount}</span> yaratildi{errCount > 0 && <>, <span className="text-red-600 font-semibold">{errCount}</span> xato</>}</span>
                    {errCount > 0 && <Button variant="secondary" onClick={createAll}>Xatolarni qayta urinish</Button>}
                    <Button onClick={onClose}>Yopish</Button>
                  </>
                ) : (
                  <>
                    <span className="text-xs text-gray-400">{validCount} ta yaratiladi</span>
                    <Button disabled={validCount === 0 || creating} onClick={createAll} icon={creating ? <Loader2 className="w-4 h-4 animate-spin" /> : undefined}>
                      {creating ? `${progress.done}/${progress.total}…` : `Yaratish (${validCount})`}
                    </Button>
                  </>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
