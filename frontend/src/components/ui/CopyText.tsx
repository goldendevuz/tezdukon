import { useState } from "react";
import type { ReactNode } from "react";
import { Copy, Check } from "lucide-react";
import { cn } from "@/lib/cmd";

/**
 * Magic UX #03 — bir bosishda nusxalash.
 * Matn + hoverda nusxa ikoni; bosilganda "✓ Nusxalandi" (0.9s).
 * Klaviatura: fokuslanadi, Enter nusxalaydi. Mobil: ikon doim ko'rinadi.
 */
export function CopyText({ value, children, className }: { value: string; children?: ReactNode; className?: string }) {
  const [copied, setCopied] = useState(false);
  if (!value) return <>{children ?? "—"}</>;

  const copy = async (e: React.MouseEvent | React.KeyboardEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = value; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); } catch {}
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 900);
  };

  return (
    <button
      type="button"
      onClick={copy}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); copy(e); } }}
      title={copied ? "Nusxalandi" : "Nusxalash"}
      className={cn(
        "group/copy inline-flex items-center gap-1 rounded outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 -mx-1 px-1",
        className,
      )}
    >
      <span>{children ?? value}</span>
      {copied ? (
        <Check className="w-3.5 h-3.5 text-green-600 shrink-0" />
      ) : (
        <Copy className="w-3.5 h-3.5 text-gray-300 shrink-0 opacity-0 group-hover/copy:opacity-100 max-[640px]:opacity-100 transition-opacity" />
      )}
    </button>
  );
}
