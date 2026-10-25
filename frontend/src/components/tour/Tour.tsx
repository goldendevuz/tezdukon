import { useEffect, useLayoutEffect, useRef, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X, Check, GraduationCap } from "lucide-react";
import { cn } from "@/lib/cmd";

export interface TourStep {
  /** Nishon element CSS selektori. Topilmasa — qadam markazda (spotlightsiz) ko'rsatiladi. */
  selector?: string;
  title: string;
  body: string;
  placement?: "top" | "bottom" | "left" | "right" | "auto";
  /** Nishon atrofidagi bo'sh joy (px). */
  padding?: number;
}

type Rect = { top: number; left: number; width: number; height: number };
const CARD_W = 340;
const GAP = 14;

function readRect(sel?: string): Rect | null {
  if (!sel) return null;
  const el = document.querySelector(sel) as HTMLElement | null;
  if (!el || el.offsetParent === null) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;
  return { top: r.top, left: r.left, width: r.width, height: r.height };
}

/** Tur mexanizmi — spotlight + tooltip karta. Klaviatura bilan boshqariladi. */
export function Tour({ steps, onClose, onFinish }: { steps: TourStep[]; onClose: () => void; onFinish?: () => void }) {
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [ready, setReady] = useState(false);
  const rafRef = useRef<number>();

  const step = steps[i];
  const pad = step?.padding ?? 8;
  const last = i === steps.length - 1;

  const finish = useCallback(() => { onFinish?.(); onClose(); }, [onFinish, onClose]);
  const next = useCallback(() => { if (last) finish(); else setI((v) => v + 1); }, [last, finish]);
  const prev = useCallback(() => setI((v) => Math.max(0, v - 1)), []);

  // Nishonni topib, ko'rinishga scroll qilib, rect ni kuzatib turish
  useLayoutEffect(() => {
    setReady(false);
    const el = step?.selector ? (document.querySelector(step.selector) as HTMLElement | null) : null;
    if (el) el.scrollIntoView({ block: "center", inline: "nearest", behavior: "smooth" });
    let tries = 0;
    const tick = () => {
      const r = readRect(step?.selector);
      setRect(r);
      setReady(true);
      tries += 1;
      if (tries < 40) rafRef.current = requestAnimationFrame(tick); // ~0.6s davomida joyni kuzatadi (scroll/animatsiya)
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, [i, step?.selector]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight" || e.key === "Enter") { e.preventDefault(); next(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); prev(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev, onClose]);

  if (!step) return null;

  // Tooltip joylashuvi
  const vw = window.innerWidth, vh = window.innerHeight;
  let cardTop: number, cardLeft: number, arrow: "up" | "down" | null = null;
  if (rect) {
    const spaceBelow = vh - (rect.top + rect.height);
    const below = spaceBelow > 200 || spaceBelow > rect.top;
    cardTop = below ? rect.top + rect.height + pad + GAP : Math.max(GAP, rect.top - pad - GAP - 180);
    cardLeft = rect.left + rect.width / 2 - CARD_W / 2;
    arrow = below ? "up" : "down";
    cardLeft = Math.max(GAP, Math.min(cardLeft, vw - CARD_W - GAP));
    cardTop = Math.max(GAP, Math.min(cardTop, vh - 210));
  } else {
    cardTop = vh / 2 - 110;
    cardLeft = vw / 2 - CARD_W / 2;
  }

  return createPortal(
    <div className="fixed inset-0 z-[200]" style={{ animation: "fadeIn .2s ease" }}>
      {/* Spotlight — nishon atrofida teshik hosil qiluvchi qatlam */}
      {rect ? (
        <div
          onClick={next}
          style={{
            position: "fixed",
            top: rect.top - pad, left: rect.left - pad,
            width: rect.width + pad * 2, height: rect.height + pad * 2,
            borderRadius: 12,
            boxShadow: "0 0 0 9999px rgba(15,23,42,.62), 0 0 0 2px rgba(99,102,241,.9)",
            transition: ready ? "all .28s cubic-bezier(.4,0,.2,1)" : undefined,
            pointerEvents: "auto",
          }}
        />
      ) : (
        <div className="fixed inset-0" style={{ background: "rgba(15,23,42,.62)" }} onClick={onClose} />
      )}

      {/* Tooltip karta */}
      <div
        style={{ position: "fixed", top: cardTop, left: cardLeft, width: CARD_W, transition: ready ? "top .28s, left .28s" : undefined }}
        className="rounded-2xl bg-white shadow-2xl border border-gray-100 overflow-hidden"
      >
        {arrow && (
          <span
            style={{
              position: "absolute",
              left: Math.max(16, Math.min(CARD_W - 28, (rect!.left + rect!.width / 2) - cardLeft - 6)),
              [arrow === "up" ? "top" : "bottom"]: -6, width: 12, height: 12,
              background: "#fff", transform: "rotate(45deg)",
              borderTop: arrow === "up" ? "1px solid #f3f4f6" : undefined,
              borderLeft: arrow === "up" ? "1px solid #f3f4f6" : undefined,
              borderBottom: arrow === "down" ? "1px solid #f3f4f6" : undefined,
              borderRight: arrow === "down" ? "1px solid #f3f4f6" : undefined,
            } as React.CSSProperties}
          />
        )}
        <div className="p-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-gray-900 text-[15px] leading-tight">{step.title}</p>
                <button onClick={onClose} className="text-gray-300 hover:text-gray-600 shrink-0 -mr-1 -mt-0.5" title="Yopish (Esc)"><X className="w-4 h-4" /></button>
              </div>
              <p className="text-[13px] text-gray-500 mt-1.5 leading-relaxed">{step.body}</p>
            </div>
          </div>

          <div className="flex items-center justify-between mt-4">
            {/* Progress nuqtalari */}
            <div className="flex items-center gap-1.5">
              {steps.map((_, idx) => (
                <button key={idx} onClick={() => setI(idx)} aria-label={`${idx + 1}-qadam`}
                  className={cn("h-1.5 rounded-full transition-all", idx === i ? "w-5 bg-primary-600" : "w-1.5 bg-gray-200 hover:bg-gray-300")} />
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              {i > 0 && (
                <button onClick={prev} className="h-8 px-2.5 rounded-lg text-sm text-gray-600 hover:bg-gray-100 inline-flex items-center gap-1">
                  <ChevronLeft className="w-4 h-4" /> Orqaga
                </button>
              )}
              <button onClick={next} className="h-8 px-3 rounded-lg text-sm font-medium bg-primary-600 text-white hover:bg-primary-700 inline-flex items-center gap-1">
                {last ? <>Tugatish <Check className="w-4 h-4" /></> : <>Keyingi <ChevronRight className="w-4 h-4" /></>}
              </button>
            </div>
          </div>
        </div>
        {/* Pastki qator: qadam sanog'i + o'tkazib yuborish */}
        <div className="flex items-center justify-between px-4 py-2 bg-gray-50 border-t border-gray-100">
          <span className="text-[11px] text-gray-400 tabular-nums">{i + 1} / {steps.length}</span>
          {!last && <button onClick={onClose} className="text-[11px] text-gray-400 hover:text-gray-600">O'tkazib yuborish</button>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
