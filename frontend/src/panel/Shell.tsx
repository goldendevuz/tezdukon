import { useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import {
  Boxes,
  LayoutDashboard,
  CalendarCheck,
  ListChecks,
  LogOut,
  MoreHorizontal,
  Monitor,
  Moon,
  Package,
  ReceiptText,
  Wallet,
  BarChart3,
  Settings as SettingsIcon,
  Sun,
  Truck,
  Users,
  X,
} from "lucide-react";
import { useState } from "react";
import { api } from "./session";
import { useTranslation } from "react-i18next";
import { NavLink, Outlet, useLocation } from "react-router";
import { currentLocale, setLocale } from "../shared/i18n";
import { getTheme, setTheme, type ThemeMode } from "../shared/theme";
import { Logo } from "../shared/ui";
import type { Task, User } from "../shared/types";
import { canSeeReports, isCourierOnly, useMe } from "./App";
import { SyncStatus } from "./components/SyncStatus";
import { useSync } from "./offline/outbox";
import { logout as signOut } from "./offline/start";

type NavItem = { to: string; key: string; icon: typeof Truck; end?: boolean; primary?: boolean };

const NAV: NavItem[] = [
  { to: "/", key: "dashboard", icon: LayoutDashboard, end: true, primary: true },
  { to: "/tasks", key: "tasks", icon: ListChecks, primary: true },
  { to: "/deliveries", key: "deliveries", icon: Truck, primary: true },
  { to: "/orders", key: "orders", icon: ReceiptText, primary: true },
  { to: "/products", key: "products", icon: Package },
  { to: "/stock", key: "stock", icon: Boxes, primary: true },
  { to: "/attendance", key: "attendance", icon: CalendarCheck, primary: true },
  { to: "/payroll", key: "payroll", icon: Wallet },
  { to: "/reports", key: "reports", icon: BarChart3 },
  { to: "/staff", key: "staff", icon: Users },
  { to: "/settings", key: "settings", icon: SettingsIcon },
];

/** Kuryer roli bo'lsa "Yetkazishlarim" ko'rinadi; faqat kuryer bo'lsa — faqat shu va buyurtmalar. */
function navFor(user: User): NavItem[] {
  if (isCourierOnly(user)) return NAV.filter((n) => ["deliveries", "orders", "attendance", "payroll"].includes(n.key));
  const courier = user.roles.includes("courier");
  const admin = user.roles.includes("owner") || user.roles.includes("admin");
  return NAV.filter((n) => {
    if (n.key === "deliveries") return courier;
    if (n.key === "reports") return canSeeReports(user);
    // «Xodimlar» va «Sozlamalar» faqat ega/administrator uchun
    if (["staff", "settings"].includes(n.key)) return admin;
    return true;
  });
}

const THEME_ICON = { light: Sun, dark: Moon, system: Monitor };
const NEXT_THEME: Record<ThemeMode, ThemeMode> = { system: "light", light: "dark", dark: "system" };

export function Shell() {
  const { t } = useTranslation();
  const { user, tenant } = useMe();
  const qc = useQueryClient();
  const [theme, setThemeState] = useState(getTheme);
  const ThemeIcon = THEME_ICON[theme];
  const nav = navFor(user);
  const [moreOpen, setMoreOpen] = useState(false);
  const location = useLocation();

  // Ochiq vazifalar soni — menyudagi nishon uchun (tez-tez so'ralmaydi)
  const tasks = useQuery({
    queryKey: ["tasks"],
    queryFn: () => api.get<Task[]>("/api/tasks"),
    refetchInterval: 90_000,
    enabled: !isCourierOnly(user),
  });
  const openTasks = (tasks.data ?? []).filter((x) => x.status === "open").length;
  const badge = (key: string) => (key === "tasks" ? openTasks : 0);

  const primary = nav.filter((n) => n.primary).slice(0, 4);
  const overflow = nav.filter((n) => !primary.includes(n));
  const overflowActive = overflow.some((n) => location.pathname.startsWith(n.to) && n.to !== "/");

  const unsent = useSync().entries.length;
  const logout = () => {
    if (unsent && !window.confirm(t("offline.logoutConfirm", { n: unsent }))) return;
    void signOut(qc);
  };

  return (
    <div className="min-h-dvh lg:pl-64">
      {/* Desktop: yon panel */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-zinc-200/70 bg-white px-4 py-4 lg:flex dark:border-ink-800 dark:bg-ink-900">
        <Logo className="px-2" />
        <div className="card-pop mt-4 shrink-0 rounded-2xl bg-mist px-3 py-2 dark:bg-ink-800">
          <p className="truncate text-sm font-semibold">{tenant.name}</p>
          <p className="truncate text-xs text-zinc-500">{user.full_name}</p>
        </div>
        <nav className="mt-4 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto pr-1">
          {nav.map(({ to, key, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                clsx(
                  "flex shrink-0 items-center gap-3 rounded-full border-2 px-3 py-2 text-sm font-bold transition",
                  isActive
                    ? "border-ink-950 bg-amber-300 text-ink-950 shadow-[3px_3px_0_var(--color-ink-950)] dark:border-brand-300 dark:shadow-[3px_3px_0_#000]"
                    : "border-transparent text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-ink-800",
                )
              }
            >
              <Icon className="size-[18px]" />
              {t(`nav.${key}`)}
              {badge(key) > 0 && (
                <span className="tabular ml-auto rounded-full bg-brand-500 px-2 py-0.5 text-[11px] font-bold text-white">
                  {badge(key)}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="flex shrink-0 items-center gap-1 border-t border-zinc-200/70 pt-3 dark:border-ink-800">
          <LocaleSwitch />
          <button
            type="button"
            title={t("common.theme")}
            onClick={() => {
              const next = NEXT_THEME[theme];
              setTheme(next);
              setThemeState(next);
            }}
            className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-ink-800"
          >
            <ThemeIcon className="size-4" />
          </button>
          <button
            type="button"
            onClick={logout}
            title={t("common.logout")}
            className="ml-auto rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-ink-800"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </aside>

      {/* Mobil: yuqori panel */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-zinc-200/70 bg-white/85 px-4 backdrop-blur lg:hidden dark:border-ink-800 dark:bg-ink-900/85">
        <Logo withText={false} />
        <span className="truncate px-3 text-sm font-semibold">{tenant.name}</span>
        <div className="flex items-center gap-1">
          <LocaleSwitch />
          <button type="button" onClick={logout} className="rounded-lg p-2 text-zinc-500">
            <LogOut className="size-4" />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-5 pb-28 sm:px-6 lg:px-8 lg:pt-8 lg:pb-12">
        <SyncStatus />
        <Outlet />
      </main>

      {/* Mobil: pastki navigatsiya — asosiy bo'limlar + «Menyu» varag'i */}
      <nav
        style={{ gridTemplateColumns: `repeat(${primary.length + (overflow.length ? 1 : 0)}, minmax(0, 1fr))` }}
        className="fixed inset-x-0 bottom-0 z-20 grid border-t border-zinc-200/70 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden dark:border-ink-800 dark:bg-ink-900/95"
      >
        {primary.map(({ to, key, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={() => setMoreOpen(false)}
            className={({ isActive }) =>
              clsx(
                "relative flex flex-col items-center gap-1 py-2 text-[10px] font-semibold",
                isActive ? "text-brand-600 dark:text-brand-300" : "text-zinc-500",
              )
            }
          >
            <span className="relative">
              <Icon className="size-5" />
              {badge(key) > 0 && (
                <span className="tabular absolute -top-1.5 -right-2.5 min-w-4 rounded-full bg-brand-500 px-1 text-center text-[10px] leading-4 font-bold text-white">
                  {badge(key)}
                </span>
              )}
            </span>
            <span className="max-w-full truncate px-0.5">{t(`nav.${key}`)}</span>
          </NavLink>
        ))}
        {overflow.length > 0 && (
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={clsx(
              "flex flex-col items-center gap-1 py-2 text-[10px] font-semibold",
              overflowActive ? "text-brand-600 dark:text-brand-300" : "text-zinc-500",
            )}
          >
            <MoreHorizontal className="size-5" />
            <span>{t("nav.more")}</span>
          </button>
        )}
      </nav>

      {moreOpen && (
        <div className="fixed inset-0 z-30 lg:hidden" role="dialog" aria-modal="true">
          <button type="button" aria-label={t("common.cancel")} className="absolute inset-0 bg-black/40" onClick={() => setMoreOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl dark:bg-ink-900">
            <div className="mb-3 flex items-center justify-between">
              <p className="font-bold">{t("nav.more")}</p>
              <button type="button" onClick={() => setMoreOpen(false)} className="rounded-lg p-2 text-zinc-500" aria-label={t("common.cancel")}>
                <X className="size-5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {overflow.map(({ to, key, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setMoreOpen(false)}
                  className={({ isActive }) =>
                    clsx(
                      "flex flex-col items-center gap-2 rounded-2xl px-2 py-4 text-xs font-semibold",
                      isActive
                        ? "bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-200"
                        : "bg-mist text-zinc-700 dark:bg-ink-800 dark:text-zinc-300",
                    )
                  }
                >
                  <Icon className="size-6" />
                  {t(`nav.${key}`)}
                </NavLink>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function LocaleSwitch() {
  const { i18n } = useTranslation();
  const loc = currentLocale();
  return (
    <div className="flex rounded-lg bg-zinc-100 p-0.5 text-xs font-bold dark:bg-ink-800" data-lang={i18n.language}>
      {(["uz", "ru"] as const).map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => setLocale(l)}
          className={clsx(
            "rounded-md px-2 py-1 uppercase transition",
            loc === l ? "bg-white shadow-sm dark:bg-ink-700" : "text-zinc-500",
          )}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
