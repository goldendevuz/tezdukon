import { useEffect, useRef, useState, useCallback } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cmd";
import { Kbd, Tooltip } from "./base";

export type MenuItem =
  | { separator: true }
  | { header: string }
  | {
      id: string;
      label: string;
      icon?: ReactNode;
      shortcut?: string;
      onSelect: () => void;
      danger?: boolean;
      disabled?: boolean;
      disabledReason?: string;
    };

function MenuList({ items, onClose }: { items: MenuItem[]; onClose: () => void }) {
  return (
    <div className="min-w-[200px] py-1" role="menu">
      {items.map((it, i) => {
        if ("separator" in it) return <div key={i} className="my-1 h-px bg-gray-100" />;
        if ("header" in it)
          return <div key={i} className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-gray-400">{it.header}</div>;
        const row = (
          <button
            key={it.id}
            role="menuitem"
            disabled={it.disabled}
            onClick={() => { if (it.disabled) return; onClose(); it.onSelect(); }}
            className={cn(
              "w-full flex items-center gap-2.5 px-3 py-1.5 text-sm text-left transition-colors",
              it.disabled ? "text-gray-300 cursor-not-allowed"
                : it.danger ? "text-red-600 hover:bg-red-50" : "text-gray-700 hover:bg-primary-50 hover:text-primary-700",
            )}
          >
            {it.icon && <span className="w-4 h-4 shrink-0 flex items-center justify-center opacity-80">{it.icon}</span>}
            <span className="flex-1 truncate">{it.label}</span>
            {it.shortcut && <Kbd>{it.shortcut}</Kbd>}
          </button>
        );
        return it.disabled && it.disabledReason ? (
          <Tooltip key={it.id} label={it.disabledReason}>{row}</Tooltip>
        ) : row;
      })}
    </div>
  );
}

/* ── Dropdown menu (trigger + panel) ── */
export function Menu({ trigger, items, align = "left" }: { trigger: (p: { open: boolean; toggle: () => void }) => ReactNode; items: MenuItem[]; align?: "left" | "right" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <div ref={ref} className="relative inline-flex">
      {trigger({ open, toggle: () => setOpen((v) => !v) })}
      {open && (
        <>
          <div className="fixed inset-0 z-[60]" onClick={() => setOpen(false)} />
          <div className={cn("absolute top-full mt-1.5 z-[61] rounded-xl border border-gray-200 bg-white shadow-lg animate-fade-in", align === "right" ? "right-0" : "left-0")}>
            <MenuList items={items} onClose={() => setOpen(false)} />
          </div>
        </>
      )}
    </div>
  );
}

/* ── Split button — asosiy action + dropdown variantlar ── */
export function SplitButton({ label, icon, onClick, items, disabled }: { label: string; icon?: ReactNode; onClick: () => void; items: MenuItem[]; disabled?: boolean }) {
  return (
    <div className="inline-flex rounded-lg shadow-sm">
      <button
        onClick={onClick}
        disabled={disabled}
        className="inline-flex items-center gap-1.5 h-9 pl-3.5 pr-3 rounded-l-lg bg-primary-600 text-white text-sm font-medium hover:bg-primary-700 disabled:opacity-50 outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40"
      >
        {icon}{label}
      </button>
      <Menu
        align="right"
        items={items}
        trigger={({ toggle }) => (
          <button
            onClick={toggle}
            disabled={disabled}
            aria-label="Boshqa variantlar"
            className="inline-flex items-center justify-center h-9 w-8 rounded-r-lg bg-primary-600 text-white border-l border-white/20 hover:bg-primary-700 disabled:opacity-50 outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40"
          >
            <ChevronDown className="w-4 h-4" />
          </button>
        )}
      />
    </div>
  );
}

/* ── Context menu (o'ng tugma) ── */
export function useContextMenu() {
  const [state, setState] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null);
  const open = useCallback((e: React.MouseEvent, items: MenuItem[]) => {
    e.preventDefault();
    const x = Math.min(e.clientX, window.innerWidth - 230);
    const y = Math.min(e.clientY, window.innerHeight - 40 - items.length * 34);
    setState({ x, y, items });
  }, []);
  const close = useCallback(() => setState(null), []);
  useEffect(() => {
    if (!state) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state, close]);

  const menu = state
    ? createPortal(
        <>
          <div className="fixed inset-0 z-[65]" onClick={close} onContextMenu={(e) => { e.preventDefault(); close(); }} />
          <div className="fixed z-[66] rounded-xl border border-gray-200 bg-white shadow-xl animate-fade-in" style={{ left: state.x, top: state.y }}>
            <MenuList items={state.items} onClose={close} />
          </div>
        </>,
        document.body,
      )
    : null;
  return { open, menu };
}
