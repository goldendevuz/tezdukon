import clsx from "clsx";
import { Loader2 } from "lucide-react";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";
import { forwardRef } from "react";

export function Logo({ className, withText = true }: { className?: string; withText?: boolean }) {
  return (
    <span className={clsx("inline-flex items-center gap-2.5", className)}>
      <img src="/logo.svg" alt="" width={32} height={32} className="size-8 shrink-0" />
      {withText && <span className="text-lg font-extrabold tracking-tight">Tezdukon</span>}
    </span>
  );
}

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const buttonStyles: Record<ButtonVariant, string> = {
  primary:
    "bg-brand-500 text-white shadow-sm shadow-brand-500/25 hover:bg-brand-600 active:bg-brand-700",
  secondary:
    "bg-white text-ink-950 ring-1 ring-zinc-200 hover:bg-zinc-50 dark:bg-ink-800 dark:text-zinc-100 dark:ring-ink-700 dark:hover:bg-ink-700",
  ghost: "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-ink-800",
  danger: "bg-white text-red-600 ring-1 ring-red-200 hover:bg-red-50 dark:bg-ink-800 dark:ring-red-900/60",
};

export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: ButtonVariant;
    size?: "sm" | "md" | "lg";
    loading?: boolean;
  }
>(function Button({ variant = "primary", size = "md", loading, className, children, disabled, ...rest }, ref) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={clsx(
        "inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition disabled:pointer-events-none disabled:opacity-50",
        size === "sm" && "h-8 px-3 text-sm",
        size === "md" && "h-10 px-4 text-sm",
        size === "lg" && "h-12 px-5 text-base",
        buttonStyles[variant],
        className,
      )}
      {...rest}
    >
      {loading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  );
});

const fieldBase =
  "w-full rounded-xl border-0 bg-white px-3.5 text-sm text-ink-950 ring-1 ring-zinc-200 transition placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-ink-900 dark:text-zinc-100 dark:ring-ink-700";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...rest }, ref) {
    return <input ref={ref} className={clsx(fieldBase, "h-10", className)} {...rest} />;
  },
);

export function Select({ className, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={clsx(fieldBase, "h-10 pr-8", className)} {...rest} />;
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">{label}</span>
      {children}
      {hint && <span className="block text-xs text-zinc-500">{hint}</span>}
    </label>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={clsx(
        "rounded-2xl bg-white ring-1 ring-zinc-200/70 dark:bg-ink-900 dark:ring-ink-800",
        className,
      )}
    >
      {children}
    </div>
  );
}

type Tone = "gray" | "brand" | "green" | "amber" | "red" | "blue";

const tones: Record<Tone, string> = {
  gray: "bg-zinc-100 text-zinc-700 dark:bg-ink-800 dark:text-zinc-300",
  brand: "bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-200",
  green: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  amber: "bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300",
  red: "bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300",
  blue: "bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300",
};

export function Badge({ tone = "gray", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}

export const statusTone: Record<string, Tone> = {
  new: "brand",
  confirmed: "blue",
  delivering: "amber",
  delivered: "green",
  cancelled: "gray",
  unpaid: "gray",
  pending_check: "amber",
  paid: "green",
};

export function Spinner({ className }: { className?: string }) {
  return (
    <div className={clsx("flex justify-center py-16 text-zinc-400", className)}>
      <Loader2 className="size-6 animate-spin" />
    </div>
  );
}

export function Empty({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-16 text-center">
      {icon && <div className="mb-1 text-zinc-300 dark:text-ink-700">{icon}</div>}
      <p className="font-semibold text-zinc-700 dark:text-zinc-300">{title}</p>
      {children && <div className="text-sm text-zinc-500">{children}</div>}
    </div>
  );
}
