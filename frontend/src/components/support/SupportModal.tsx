import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { LifeBuoy, X, Send, Phone, Mail, MessageCircle, BookOpen } from "lucide-react";
import { startTour } from "@/components/tour/TourHost";

const CHANNELS = [
  { icon: <MessageCircle className="w-5 h-5" />, label: "Telegram", value: "@bogcha_support", href: "https://t.me/bogcha_support", hint: "Eng tez javob — 09:00–21:00" },
  { icon: <Phone className="w-5 h-5" />, label: "Qo'ng'iroq", value: "+998 71 200 70 70", href: "tel:+998712007070", hint: "Ish kunlari 09:00–18:00" },
  { icon: <Mail className="w-5 h-5" />, label: "Email", value: "support@bogcha.uz", href: "mailto:support@bogcha.uz", hint: "24 soat ichida javob" },
];

/** window 'support:open' hodisasi bilan ochiladi. */
export function openSupport() {
  window.dispatchEvent(new Event("support:open"));
}

export function SupportModal() {
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const [sent, setSent] = useState(false);

  useEffect(() => {
    const on = () => { setOpen(true); setSent(false); };
    window.addEventListener("support:open", on);
    return () => window.removeEventListener("support:open", on);
  }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open) return null;

  const submit = () => {
    if (!msg.trim()) return;
    // Telegramga tayyor xabar bilan yo'naltirish (backend ticket API kelguncha)
    window.open(`https://t.me/bogcha_support?text=${encodeURIComponent(msg)}`, "_blank");
    setSent(true);
    setMsg("");
  };

  return createPortal(
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-4" style={{ animation: "fadeIn .2s ease" }}>
      <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
      <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center"><LifeBuoy className="w-5 h-5" /></div>
            <div>
              <p className="font-semibold text-gray-900 leading-tight">Qo'llab-quvvatlash</p>
              <p className="text-xs text-gray-400">Savol yoki muammo bo'lsa — biz yordam beramiz</p>
            </div>
          </div>
          <button onClick={() => setOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-5 space-y-4">
          {/* Bog'lanish kanallari */}
          <div className="space-y-2">
            {CHANNELS.map((c) => (
              <a key={c.label} href={c.href} target="_blank" rel="noreferrer"
                className="flex items-center gap-3 p-3 rounded-xl border border-gray-200 hover:border-primary-300 hover:bg-primary-50/40 transition-colors group">
                <div className="w-9 h-9 rounded-lg bg-gray-100 text-gray-500 group-hover:bg-primary-100 group-hover:text-primary-600 flex items-center justify-center shrink-0">{c.icon}</div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900">{c.label} · <span className="text-primary-600">{c.value}</span></p>
                  <p className="text-xs text-gray-400">{c.hint}</p>
                </div>
              </a>
            ))}
          </div>

          {/* Tezkor xabar */}
          <div>
            <label className="text-xs font-medium text-gray-500 mb-1.5 block">Tezkor xabar</label>
            {sent ? (
              <div className="text-sm text-green-700 bg-green-50 border border-green-200 rounded-xl p-3 text-center">Rahmat! Xabaringiz Telegram orqali yuborishga tayyorlandi.</div>
            ) : (
              <div className="flex items-end gap-2">
                <textarea value={msg} onChange={(e) => setMsg(e.target.value)} rows={2} placeholder="Muammoni qisqacha yozing…"
                  className="flex-1 rounded-xl border border-gray-200 px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-400" />
                <button onClick={submit} disabled={!msg.trim()} className="h-9 px-3 rounded-xl bg-primary-600 text-white text-sm font-medium hover:bg-primary-700 disabled:opacity-40 inline-flex items-center gap-1.5 shrink-0"><Send className="w-4 h-4" /> Yuborish</button>
              </div>
            )}
          </div>

          {/* Qo'llanma */}
          <button onClick={() => { setOpen(false); startTour(); }}
            className="w-full flex items-center gap-3 p-3 rounded-xl border border-dashed border-gray-200 hover:bg-gray-50 text-left">
            <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0"><BookOpen className="w-5 h-5" /></div>
            <div>
              <p className="text-sm font-medium text-gray-900">Ushbu sahifa qo'llanmasi</p>
              <p className="text-xs text-gray-400">Interaktiv tur bilan bosqichma-bosqich o'rganing</p>
            </div>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
