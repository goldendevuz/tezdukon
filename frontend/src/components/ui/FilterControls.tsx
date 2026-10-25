import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { Filter, X } from "lucide-react";
import { cn } from "@/lib/cmd";
import { ClearIcon } from "./icons";

/** Bolalar bo'limidagidek segmented holat/tab filtri. */
export function SegmentedTabs({
  options,
  value,
  onChange,
  className,
}: {
  options: { key: string; label: string; count?: number }[];
  value: string;
  onChange: (key: string) => void;
  className?: string;
}) {
  return (
    <div className={cn("inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-gray-100 shrink-0", className)}>
      {options.map((o) => (
        <button
          key={o.key}
          onClick={() => onChange(o.key)}
          className={cn(
            "px-2.5 h-7 rounded-md text-[13px] font-medium inline-flex items-center gap-1 whitespace-nowrap transition-colors",
            value === o.key ? "bg-white text-primary-700 shadow-sm" : "text-gray-500 hover:text-gray-800",
          )}
        >
          {o.label}
          {o.count !== undefined && (
            <span className={cn("text-[10px] px-1 rounded-full tabular-nums", value === o.key ? "bg-primary-100 text-primary-700" : "bg-gray-200/70 text-gray-500")}>{o.count}</span>
          )}
        </button>
      ))}
    </div>
  );
}

/** Bolalar bo'limidagidek "Filtr" tugmasi + tugma ostiga biriktirilgan panel. */
export function FilterPopover({
  activeCount = 0,
  onReset,
  children,
  width = 304,
  label = "Filtr",
}: {
  activeCount?: number;
  onReset?: () => void;
  children: ReactNode;
  width?: number;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  function toggle() {
    if (open) { setOpen(false); return; }
    const r = btnRef.current?.getBoundingClientRect();
    if (r) {
      const left = Math.min(r.left, window.innerWidth - width - 12);
      setPos({ left: Math.max(12, left), top: r.bottom + 6 });
    }
    setOpen(true);
  }
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        ref={btnRef}
        onClick={toggle}
        className={cn(
          "h-9 px-3 rounded-lg border text-sm inline-flex items-center gap-1.5 shrink-0",
          activeCount || open ? "border-primary-300 text-primary-700 bg-primary-50" : "border-gray-200 text-gray-600 hover:bg-gray-50",
        )}
      >
        <Filter className="w-4 h-4" /> {label}
        {activeCount > 0 && <span className="tabular-nums px-1 rounded-full bg-primary-100 text-primary-700 text-[11px]">{activeCount}</span>}
      </button>
      {open && pos && createPortal(
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div style={{ position: "fixed", left: pos.left, top: pos.top, width }} className="z-50 bg-white border border-gray-200 rounded-xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-gray-100 bg-gray-50/70">
              <p className="font-semibold text-sm text-gray-900 inline-flex items-center gap-1.5">
                <Filter className="w-4 h-4 text-primary-600" /> Filtrlar
                {activeCount > 0 && <span className="text-[11px] font-medium px-1.5 rounded-full bg-primary-100 text-primary-700 tabular-nums">{activeCount}</span>}
              </p>
              <button onClick={() => setOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-4 space-y-3.5">{children}</div>
            <div className="flex items-center gap-2 px-4 py-2.5 border-t border-gray-100 bg-gray-50/70">
              <button
                onClick={onReset}
                disabled={!activeCount}
                className="flex-1 h-8 rounded-lg text-xs font-medium border border-gray-200 text-gray-600 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 disabled:opacity-40 disabled:hover:text-gray-600 disabled:hover:bg-transparent disabled:hover:border-gray-200 inline-flex items-center justify-center gap-1.5"
              >
                <ClearIcon className="w-3.5 h-3.5" /> Tozalash
              </button>
              <button onClick={() => setOpen(false)} className="flex-1 h-8 rounded-lg text-xs font-medium bg-primary-600 text-white hover:bg-primary-700">Tayyor</button>
            </div>
          </div>
        </>,
        document.body,
      )}
    </>
  );
}
