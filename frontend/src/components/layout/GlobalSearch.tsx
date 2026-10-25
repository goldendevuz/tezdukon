/**
 * §4.6 Global qidiruv — bola, ota-ona, telefon, guruh, xodim, filial.
 * Natijalar turlar bo'yicha guruhlanadi; bosilganda tegishli obyektga o'tadi.
 */

import { useState, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { api } from "@/api/axios";

interface SearchItem {
  id: number;
  title: string;
  subtitle: string;
  url: string;
}
interface SearchGroup {
  type: string;
  label: string;
  items: SearchItem[];
}
interface SearchResponse {
  query: string;
  total: number;
  groups: SearchGroup[];
}

const TYPE_ICON: Record<string, string> = {
  child: "🎒", parent: "👪", group: "👥", employee: "👔", branch: "🏢",
};

export default function GlobalSearch() {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setDebounced(q.trim()), 300);
    return () => clearTimeout(timer.current);
  }, [q]);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const { data, isFetching } = useQuery<SearchResponse>({
    queryKey: ["global-search", debounced],
    queryFn: () => api.get(`/search/?q=${encodeURIComponent(debounced)}`).then((r) => r.data),
    enabled: debounced.length >= 2,
    staleTime: 30_000,
  });

  function go(url: string) {
    setOpen(false);
    setQ("");
    navigate(url);
  }

  const showPanel = open && debounced.length >= 2;

  return (
    <div ref={ref} className="relative hidden sm:block w-56 lg:w-72">
      <div
        className="flex items-center gap-2 bg-gray-50 border rounded-lg px-3.5 py-2 transition-all focus-within:ring-2"
        style={{ borderColor: "var(--border)" }}
      >
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" className="text-gray-400 shrink-0">
          <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <input
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          placeholder="Bola, ota-ona, telefon..."
          className="bg-transparent border-none outline-none text-sm w-full"
        />
        {q && (
          <button onClick={() => { setQ(""); setOpen(false); }} className="text-gray-400 hover:text-gray-600 text-xs shrink-0">
            ✕
          </button>
        )}
      </div>

      {showPanel && (
        <div className="absolute z-50 mt-1.5 w-full sm:w-96 right-0 bg-white border border-gray-200 rounded-xl shadow-lg max-h-[70vh] overflow-y-auto animate-fade-in">
          {isFetching && !data ? (
            <p className="px-4 py-4 text-sm text-gray-400 text-center">Qidirilmoqda...</p>
          ) : !data || data.total === 0 ? (
            <p className="px-4 py-6 text-sm text-gray-400 text-center">
              "{debounced}" bo'yicha hech narsa topilmadi
            </p>
          ) : (
            data.groups.map((g) => (
              <div key={g.type} className="border-b border-gray-50 last:border-0">
                <p className="px-3 pt-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                  {g.label}
                </p>
                {g.items.map((it) => (
                  <button
                    key={`${g.type}-${it.id}`}
                    onClick={() => go(it.url)}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-blue-50 transition-colors"
                  >
                    <span className="text-base shrink-0">{TYPE_ICON[g.type] ?? "•"}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-gray-900 truncate">{it.title}</span>
                      {it.subtitle && (
                        <span className="block text-xs text-gray-400 truncate">{it.subtitle}</span>
                      )}
                    </span>
                  </button>
                ))}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
