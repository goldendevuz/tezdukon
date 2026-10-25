import { useEffect, useState, useCallback } from "react";
import clsx, { type ClassValue } from "clsx";

export const cn = (...v: ClassValue[]) => clsx(v);

/* ── Klaviatura shortcut'lari ──────────────────────────────
   Matn maydonida yozayotganda oddiy harf-shortcutlar o'chadi (⌘K bundan mustasno). */
type Combo = string; // masalan "mod+k", "/", "n", "shift+?"
type Handler = (e: KeyboardEvent) => void;

function match(e: KeyboardEvent, combo: Combo): boolean {
  const parts = combo.toLowerCase().split("+");
  const key = parts[parts.length - 1];
  const needMod = parts.includes("mod");
  const needShift = parts.includes("shift");
  const mod = e.metaKey || e.ctrlKey;
  if (needMod !== mod) return false;
  if (needShift !== e.shiftKey) return false;
  const k = e.key.toLowerCase();
  if (key === "?") return k === "?" || (k === "/" && e.shiftKey);
  return k === key;
}

const isTyping = (el: EventTarget | null) => {
  const n = el as HTMLElement | null;
  if (!n) return false;
  const tag = n.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || n.isContentEditable;
};

export function useHotkeys(map: Record<Combo, Handler>, opts: { enabled?: boolean; allowInInputFor?: Combo[] } = {}) {
  const { enabled = true, allowInInputFor = ["mod+k", "escape"] } = opts;
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      for (const combo in map) {
        if (!match(e, combo)) continue;
        if (isTyping(e.target) && !allowInInputFor.includes(combo)) continue;
        e.preventDefault();
        map[combo](e);
        return;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [map, enabled, allowInInputFor]);
}

/* ── localStorage bilan saqlanadigan preference ───────────── */
export function useLocalPref<T>(key: string, initial: T): [T, (v: T | ((p: T) => T)) => void] {
  const [val, setVal] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : initial;
    } catch {
      return initial;
    }
  });
  const set = useCallback((v: T | ((p: T) => T)) => {
    setVal((prev) => {
      const next = typeof v === "function" ? (v as (p: T) => T)(prev) : v;
      try { localStorage.setItem(key, JSON.stringify(next)); } catch {}
      return next;
    });
  }, [key]);
  return [val, set];
}

/* ── CSV eksport (mijoz tomonida) ─────────────────────────── */
export function exportCsv<T>(filename: string, rows: T[], columns: { key: string; label: string; value: (r: T) => unknown }[]) {
  const esc = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = columns.map((c) => esc(c.label)).join(",");
  const body = rows.map((r) => columns.map((c) => esc(c.value(r))).join(",")).join("\n");
  const csv = "﻿" + head + "\n" + body; // BOM — Excel'da kirill/lotin to'g'ri ochilsin
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
