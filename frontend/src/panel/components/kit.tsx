import clsx from "clsx";
import { ArrowLeft, Search } from "lucide-react";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";
import { Link } from "react-router";
import { Card, Input } from "../../shared/ui";

/** Panelning umumiy bo'laklari — landing uslubi: siyoh kontur, qattiq soya, yorqin aksentlar. */

export function PageHeader({ title, subtitle, children }: { title: ReactNode; subtitle?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-[1.75rem] leading-tight font-extrabold tracking-tight sm:text-3xl">
          <span className="marker">{title}</span>
        </h1>
        {subtitle && <p className="mt-1 text-sm font-medium text-zinc-500">{subtitle}</p>}
      </div>
      {children && <div className="flex max-w-full flex-wrap items-center gap-3">{children}</div>}
    </div>
  );
}

export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="pop inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3.5 text-sm font-bold dark:bg-ink-800">
      <ArrowLeft className="size-4" /> {children}
    </Link>
  );
}

const chipOn = "border-[var(--line)] bg-sun text-ink-950 shadow-[2px_3px_0_var(--shade)]";
const chipOff =
  "border-ink-950/15 bg-white text-zinc-600 hover:border-[var(--line)] dark:border-ink-700 dark:bg-ink-900 dark:text-zinc-300";

/** Filtr, yorliq yoki ko'p tanlovli tugma. */
export function Chip({ active, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { active: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={clsx(
        "inline-flex shrink-0 items-center gap-2 rounded-full border-2 px-3.5 py-1.5 text-sm font-bold whitespace-nowrap transition disabled:cursor-default",
        active ? chipOn : chipOff,
        className,
      )}
      {...rest}
    />
  );
}

/** Bir qatorda suriladigan chiplar; soya kesilmasligi uchun ichki bo'shliq bor. */
export function ChipRow({ children }: { children: ReactNode }) {
  return <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pt-0.5 pb-2 sm:-mx-1 sm:px-1">{children}</div>;
}

/** Bir nechta variantdan bittasi. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode }[];
  className?: string;
}) {
  return (
    <div className={clsx("flex flex-wrap gap-1 rounded-3xl border-2 border-[var(--line)] bg-white p-1 text-sm font-bold dark:bg-ink-900", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={clsx(
            "flex-1 rounded-full px-3 py-1.5 whitespace-nowrap transition",
            value === o.value ? "bg-sun text-ink-950" : "text-zinc-500 hover:bg-mist dark:hover:bg-ink-800",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function SearchInput({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className={clsx("relative", className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3.5 z-10 size-4 -translate-y-1/2 text-zinc-400" />
      <Input type="search" className="pl-10" {...rest} />
    </div>
  );
}

export function CheckPill({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label
      className={clsx(
        "inline-flex min-h-11 cursor-pointer items-center gap-2.5 rounded-full border-2 px-4 py-2 text-sm font-bold transition has-disabled:cursor-default has-disabled:opacity-60",
        checked ? "border-[var(--line)] bg-sun text-ink-950" : chipOff,
      )}
    >
      <input type="checkbox" className="size-4 shrink-0 accent-ink-950" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {children}
    </label>
  );
}

export function IconButton({ className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={clsx(
        "pop inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-white disabled:pointer-events-none disabled:opacity-40 dark:bg-ink-800",
        className,
      )}
      {...rest}
    />
  );
}

export type Accent = "sun" | "mint" | "coral" | "lilac" | "aqua";

const accentBg: Record<Accent, string> = {
  sun: "bg-sun",
  mint: "bg-mint",
  coral: "bg-coral",
  lilac: "bg-lilac",
  aqua: "bg-aqua",
};

/** Qiyshiq "stiker" belgi — landingdagi kartalar kabi. */
export function IconBadge({ accent = "sun", className, children }: { accent?: Accent; className?: string; children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className={clsx(
        "flex size-11 shrink-0 -rotate-6 items-center justify-center rounded-2xl border-2 border-ink-950 text-ink-950 [&>svg]:size-5",
        accentBg[accent],
        className,
      )}
    >
      {children}
    </span>
  );
}

const NAME_ACCENTS: Accent[] = ["sun", "mint", "aqua", "lilac", "coral"];

export function Avatar({ name }: { name: string }) {
  const code = [...name].reduce((s, ch) => s + ch.charCodeAt(0), 0);
  return (
    <IconBadge accent={NAME_ACCENTS[code % NAME_ACCENTS.length]} className="text-base font-extrabold">
      {name.slice(0, 1).toUpperCase()}
    </IconBadge>
  );
}

// Tailwind sinf nomlarini faqat to'liq yozilganda topadi, shuning uchun `!` li variantlar alohida
const tileBg: Record<Accent, string> = {
  sun: "bg-sun!",
  mint: "bg-mint!",
  coral: "bg-coral!",
  lilac: "bg-lilac!",
  aqua: "bg-aqua!",
};

/** Ko'rsatkich plitkasi. `accent` berilsa butun plitka rangli, `hero` — brend gradienti. */
export function StatTile({
  label,
  value,
  hint,
  icon,
  accent,
  hero,
  to,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  accent?: Accent;
  hero?: boolean;
  to?: string;
  className?: string;
}) {
  const filled = hero || !!accent;
  const sub = hero ? "text-white/85" : accent ? "text-ink-950/75" : "text-zinc-500";
  const body = (
    <Card
      className={clsx(
        "rise relative h-full overflow-hidden p-4",
        hero && "bg-brand-gradient! text-white",
        accent && [tileBg[accent], "text-ink-950"],
        to && "transition-transform duration-300 hover:-translate-y-1 hover:-rotate-1",
        !to && className,
      )}
    >
      {icon && (
        <span
          aria-hidden="true"
          className={clsx(
            "mb-3 flex size-10 -rotate-6 items-center justify-center rounded-2xl border-2 border-ink-950 text-ink-950 [&>svg]:size-5",
            filled ? "bg-white" : "bg-sun",
          )}
        >
          {icon}
        </span>
      )}
      <p className={clsx("text-xs font-bold", sub)}>{label}</p>
      <p className="tabular mt-0.5 text-lg font-extrabold tracking-tight break-words sm:text-2xl">{value}</p>
      {hint && <p className={clsx("mt-0.5 text-xs font-medium", sub)}>{hint}</p>}
    </Card>
  );
  return to ? (
    <Link to={to} className={clsx("block rounded-3xl", className)}>
      {body}
    </Link>
  ) : (
    body
  );
}

const noticeTone = { ok: "bg-mint", warn: "bg-sun", error: "bg-coral" };

export function Notice({ tone, children }: { tone: keyof typeof noticeTone; children: ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={clsx("rounded-2xl border-2 border-ink-950 px-4 py-3 text-sm font-bold text-ink-950", noticeTone[tone])}
    >
      {children}
    </p>
  );
}
