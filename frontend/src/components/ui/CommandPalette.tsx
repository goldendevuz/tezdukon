import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { Search, CornerDownLeft } from "lucide-react";
import { cn, useHotkeys, useLocalPref } from "@/lib/cmd";
import { Kbd } from "./base";

export interface Command {
  id: string;
  title: string;
  group: string;
  keywords?: string;
  icon?: ReactNode;
  shortcut?: string;
  perform: () => void;
}

export function CommandPalette({ commands }: { commands: Command[] }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const [recent, setRecent] = useLocalPref<string[]>("cmd:recent", []);
  const inputRef = useRef<HTMLInputElement>(null);

  useHotkeys({ "mod+k": () => setOpen((v) => !v) });
  useEffect(() => {
    const h = () => setOpen(true);
    window.addEventListener("cmdk:open", h);
    return () => window.removeEventListener("cmdk:open", h);
  }, []);
  useEffect(() => { if (open) { setQ(""); setActive(0); setTimeout(() => inputRef.current?.focus(), 20); } }, [open]);

  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) {
      const rec = recent.map((id) => commands.find((c) => c.id === id)).filter(Boolean) as Command[];
      const rest = commands.filter((c) => !recent.includes(c.id));
      return [...rec.map((c) => ({ ...c, group: "Yaqinda" })), ...rest];
    }
    const words = term.split(/\s+/);
    return commands
      .map((c) => {
        const hay = `${c.title} ${c.group} ${c.keywords ?? ""}`.toLowerCase();
        const score = words.every((w) => hay.includes(w)) ? (hay.startsWith(term) ? 3 : c.title.toLowerCase().includes(term) ? 2 : 1) : 0;
        return { c, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.c);
  }, [q, commands, recent]);

  const grouped = useMemo(() => {
    const g: Record<string, Command[]> = {};
    results.forEach((c) => { (g[c.group] ??= []).push(c); });
    return Object.entries(g);
  }, [results]);
  const flat = useMemo(() => grouped.flatMap(([, items]) => items), [grouped]);

  useEffect(() => { setActive(0); }, [q]);

  const run = (c: Command) => {
    setOpen(false);
    setRecent((r) => [c.id, ...r.filter((x) => x !== c.id)].slice(0, 6));
    c.perform();
  };

  if (!open) return null;

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(i + 1, flat.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); flat[active] && run(flat[active]); }
    else if (e.key === "Escape") setOpen(false);
  };

  let idx = -1;
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-start justify-center pt-[12vh] px-4" onKeyDown={onKey}>
      <div className="fixed inset-0 bg-gray-900/40 backdrop-blur-[2px] animate-fade-in" onClick={() => setOpen(false)} />
      <div className="relative w-full max-w-xl bg-white rounded-2xl border border-gray-200 shadow-2xl overflow-hidden animate-slide-up">
        <div className="flex items-center gap-3 px-4 border-b border-gray-100">
          <Search className="w-4 h-4 text-gray-400 shrink-0" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buyruq yoki sahifa qidiring…"
            className="flex-1 h-12 bg-transparent outline-none text-[15px] text-gray-900 placeholder:text-gray-400"
          />
          <Kbd>Esc</Kbd>
        </div>
        <div className="max-h-[52vh] overflow-y-auto py-2">
          {flat.length === 0 && <p className="text-center text-sm text-gray-400 py-8">Hech narsa topilmadi</p>}
          {grouped.map(([group, items]) => (
            <div key={group} className="mb-1">
              <p className="px-4 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-gray-400">{group}</p>
              {items.map((c) => {
                idx++;
                const isActive = idx === active;
                return (
                  <button
                    key={c.id}
                    onMouseEnter={() => setActive(flat.indexOf(c))}
                    onClick={() => run(c)}
                    className={cn("w-full flex items-center gap-3 px-4 py-2 text-left", isActive ? "bg-primary-50" : "")}
                  >
                    <span className={cn("w-4 h-4 shrink-0 flex items-center justify-center", isActive ? "text-primary-600" : "text-gray-400")}>{c.icon}</span>
                    <span className={cn("flex-1 text-sm truncate", isActive ? "text-primary-800 font-medium" : "text-gray-700")}>{c.title}</span>
                    {c.shortcut && <Kbd>{c.shortcut}</Kbd>}
                    {isActive && <CornerDownLeft className="w-3.5 h-3.5 text-primary-400" />}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}
