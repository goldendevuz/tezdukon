import { useState, useRef, useEffect, useMemo } from "react";
import { ChevronDown, Check, Search } from "lucide-react";
import { cn } from "@/lib/cmd";

export interface SelectOption {
  value: string;
  label: string;
  sub?: string;
}

interface Props {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  emptyLabel?: string;
  allowEmpty?: boolean;
  className?: string;
  disabled?: boolean;
  /** "default" — navbardagidek bordered; "filled" — forma inputlariga mos (yengil fon). */
  variant?: "default" | "filled";
}

/**
 * Qidiruvli dropdown (navbardagi filial tanlagichdek).
 * Variantlar 5 tadan ko'p bo'lsa avtomatik qidiruv maydoni chiqadi.
 * Klaviatura: ↑/↓ tanlash, Enter tasdiqlash, Esc yopish.
 */
export default function SearchableSelect({
  value,
  onChange,
  options,
  placeholder = "Tanlang",
  emptyLabel = "— Tanlang —",
  allowEmpty = true,
  className = "",
  disabled = false,
  variant = "default",
}: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const searchable = options.length > 3;

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const selected = options.find((o) => o.value === value);
  const filtered = useMemo(
    () =>
      searchable && query.trim()
        ? options.filter(
            (o) =>
              o.label.toLowerCase().includes(query.toLowerCase()) ||
              (o.sub ?? "").toLowerCase().includes(query.toLowerCase()),
          )
        : options,
    [options, query, searchable],
  );

  // Ochiq ro'yxat: bo'sh variant + filtrlangan
  const rows: (SelectOption | null)[] = allowEmpty ? [null, ...filtered] : filtered;

  useEffect(() => { if (open) setActive(0); }, [open, query]);
  useEffect(() => {
    // faol elementni ko'rinishga scroll qilish
    const el = listRef.current?.querySelector<HTMLElement>(`[data-idx="${active}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function choose(v: string) { onChange(v); setOpen(false); setQuery(""); }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!open) {
      if (e.key === "Enter" || e.key === "ArrowDown" || e.key === " ") { e.preventDefault(); setOpen(true); }
      return;
    }
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, rows.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); const r = rows[active]; choose(r ? r.value : ""); }
    else if (e.key === "Escape") { e.preventDefault(); setOpen(false); }
  }

  const triggerCls = variant === "filled"
    ? "border-transparent bg-gray-100 hover:bg-gray-200/60"
    : "border-gray-300 bg-white hover:bg-gray-50";

  return (
    <div ref={ref} className={cn("relative", className)}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => { setOpen((v) => !v); setQuery(""); }}
        onKeyDown={onKeyDown}
        className={cn(
          "w-full h-9 border rounded-lg pl-3 pr-2 text-sm text-left flex items-center justify-between gap-2 transition-colors outline-none focus:ring-2 focus:ring-primary-500/25 focus:border-primary-400 disabled:opacity-50 disabled:cursor-not-allowed",
          triggerCls,
        )}
      >
        <span className={cn("truncate", selected ? "text-gray-900" : "text-gray-400")}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown className={cn("w-4 h-4 text-gray-400 shrink-0 transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div className="absolute z-50 mt-1 w-full min-w-[180px] bg-white border border-gray-200 rounded-xl shadow-xl max-h-72 overflow-hidden flex flex-col animate-fade-in">
          {searchable && (
            <div className="p-1.5 border-b border-gray-100">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2 top-1/2 -translate-y-1/2" />
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={onKeyDown}
                  placeholder="Qidirish…"
                  className="w-full h-8 pl-7 pr-2 text-sm rounded-lg bg-gray-50 border border-transparent focus:bg-white focus:border-primary-300 focus:outline-none"
                />
              </div>
            </div>
          )}
          <div ref={listRef} className="overflow-y-auto py-1">
            {rows.length === (allowEmpty ? 1 : 0) && searchable && query.trim() ? (
              <p className="px-3 py-3 text-sm text-gray-400 text-center">Topilmadi</p>
            ) : (
              rows.map((o, idx) => {
                const isSel = o ? o.value === value : value === "";
                return (
                  <button
                    key={o ? o.value : "__empty"}
                    type="button"
                    data-idx={idx}
                    onClick={() => choose(o ? o.value : "")}
                    onMouseEnter={() => setActive(idx)}
                    className={cn(
                      "w-full text-left px-3 py-2 text-sm flex items-center gap-2 transition-colors",
                      idx === active && "bg-primary-50",
                      isSel ? "text-primary-700 font-medium" : o ? "text-gray-700" : "text-gray-400",
                    )}
                  >
                    <span className="flex-1 min-w-0 truncate">
                      {o ? o.label : emptyLabel}
                      {o?.sub && <span className="block text-[11px] text-gray-400 truncate">{o.sub}</span>}
                    </span>
                    {isSel && <Check className="w-4 h-4 text-primary-600 shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
