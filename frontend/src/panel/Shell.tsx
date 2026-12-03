import { useQuery, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import {
  Boxes,
  ShieldCheck,
  CreditCard,
  LayoutDashboard,
  CalendarCheck,
  CalendarClock,
  Scissors,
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
import type { BusinessType, Task, User } from "../shared/types";
import { canSeeReports, isAdmin, isCourierOnly, useMe } from "./App";
import { BillingBanner } from "./components/BillingBanner";
import { ModerationBanner } from "./components/ModerationBanner";
import { PlatformGraceBanner } from "./components/PlatformGraceBanner";
import { SyncStatus } from "./components/SyncStatus";
import { useSync } from "./offline/outbox";
import { logout as signOut } from "./offline/start";

type NavItem = { to: string; key: string; icon: typeof Truck; end?: boolean; primary?: boolean };

const NAV: NavItem[] = [
  { to: "/", key: "dashboard", icon: LayoutDashboard, end: true, primary: true },
  { to: "/tasks", key: "tasks", icon: ListChecks, primary: true },
  { to: "/bookings", key: "bookings", icon: CalendarClock, primary: true },
  { to: "/booking-setup", key: "bookingSetup", icon: Scissors },
  { to: "/deliveries", key: "deliveries", icon: Truck, primary: true },
  { to: "/orders", key: "orders", icon: ReceiptText, primary: true },
  { to: "/products", key: "products", icon: Package },
  { to: "/stock", key: "stock", icon: Boxes, primary: true },
  { to: "/attendance", key: "attendance", icon: CalendarCheck, primary: true },
  { to: "/payroll", key: "payroll", icon: Wallet },
  { to: "/reports", key: "reports", icon: BarChart3 },
  { to: "/staff", key: "staff", icon: Users },
  { to: "/settings", key: "settings", icon: SettingsIcon },
  { to: "/billing", key: "billing", icon: CreditCard },
  { to: "/platform", key: "platform", icon: ShieldCheck },
];

/** Kuryer roli bo'lsa "Yetkazishlarim" ko'rinadi; faqat kuryer bo'lsa — faqat shu va buyurtmalar. */
/** Do'kon va sartaroshxona bo'limlari ajratilgan: har tur faqat o'ziga tegishlisini ko'radi. */
const SHOP_ONLY = ["dashboard", "tasks", "deliveries", "orders", "products", "stock", "reports"];
const BARBERSHOP_ONLY = ["bookings", "bookingSetup"];

function navFor(user: User, platformAdmin: boolean, type: BusinessType): NavItem[] {
  const byType = (n: NavItem) => (type === "barbershop" ? !SHOP_ONLY.includes(n.key) : !BARBERSHOP_ONLY.includes(n.key));
  return navForRole(user, platformAdmin).filter(byType);
}

function navForRole(user: User, platformAdmin: boolean): NavItem[] {
  if (isCourierOnly(user)) return NAV.filter((n) => ["deliveries", "orders", "attendance", "payroll"].includes(n.key));
  const courier = user.roles.includes("courier");
  const admin = user.roles.includes("owner") || user.roles.includes("admin");
  return NAV.filter((n) => {
    if (n.key === "deliveries") return courier;
    if (n.key === "bookings") return admin || user.roles.includes("operator") || user.roles.includes("barber");
    if (n.key === "bookingSetup") return admin;
    if (n.key === "reports") return canSeeReports(user);
    if (n.key === "platform") return platformAdmin;
    // «Xodimlar» va «Sozlamalar» faqat ega/administrator uchun
    if (["staff", "settings", "billing"].includes(n.key)) return admin;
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
  const platform = useQuery({
    queryKey: ["platform-me"],
    queryFn: () => api.get<{ is_platform_admin: boolean }>("/api/admin/me"),
    staleTime: 5 * 60_000,
    retry: false,
  });
  const nav = navFor(user, platform.data?.is_platform_admin ?? false, tenant.business_type);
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
    <div className="bg-blobs min-h-dvh lg:pl-[17.5rem]">
      {/* Desktop: yon panel */}
      <aside className="card-pop fixed inset-y-3 left-3 hidden w-64 flex-col rounded-[28px] bg-white p-3 lg:flex dark:bg-ink-900">
        <Logo className="px-2 pt-1" />
        <div className="bg-brand-gradient mt-3 shrink-0 rounded-2xl border-2 border-ink-950 px-3.5 py-2.5 text-white shadow-[3px_4px_0_var(--shade)]">
          <p className="truncate text-sm font-extrabold">{tenant.name}</p>
          <p className="truncate text-xs font-medium text-white/85">{user.full_name}</p>
        </div>
        <nav className="mt-3 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-0.5 pt-0.5 pr-1.5 pb-2">
          {nav.map(({ to, key, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                clsx(
                  "flex shrink-0 items-center gap-3 rounded-full border-2 px-3 py-1.5 text-sm font-bold transition",
                  isActive
                    ? "border-ink-950 bg-amber-300 text-ink-950 shadow-[3px_3px_0_var(--color-ink-950)] dark:border-brand-300 dark:shadow-[3px_3px_0_#000]"
                    : "border-transparent text-zinc-600 hover:translate-x-1 hover:bg-mist dark:text-zinc-400 dark:hover:bg-ink-800",
                )
              }
            >
              <Icon className="size-[18px]" />
              {t(`nav.${key}`)}
              {badge(key) > 0 && (
                <span className="tabular ml-auto rounded-full border-2 border-ink-950 bg-coral px-1.5 text-[11px] leading-4 font-extrabold text-ink-950">
                  {badge(key)}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="rule-t flex shrink-0 items-center gap-1 pt-3">
          <LocaleSwitch />
          <button
            type="button"
            title={t("common.theme")}
            onClick={() => {
              const next = NEXT_THEME[theme];
              setTheme(next);
              setThemeState(next);
            }}
            className="rounded-full p-2 text-zinc-500 transition hover:bg-sun hover:text-ink-950"
          >
            <ThemeIcon className="size-4" />
          </button>
          <button
            type="button"
            onClick={logout}
            title={t("common.logout")}
            className="ml-auto rounded-full p-2 text-zinc-500 transition hover:bg-coral hover:text-ink-950"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </aside>

      {/* Mobil: yuqori panel */}
      <header className="card-pop sticky top-2 z-20 mx-3 mt-2 flex h-14 items-center justify-between rounded-full bg-white/90 px-3 backdrop-blur lg:hidden dark:bg-ink-900/90">
        <Logo withText={false} />
        <span className="min-w-0 truncate px-3 text-sm font-extrabold">{tenant.name}</span>
        <div className="flex items-center gap-1">
          <LocaleSwitch />
          <button type="button" onClick={logout} title={t("common.logout")} aria-label={t("common.logout")} className="rounded-full p-2 text-zinc-500">
            <LogOut className="size-4" />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pt-6 pb-32 sm:px-6 lg:px-6 lg:pt-6 lg:pb-12 xl:px-8">
        <SyncStatus />
        <ModerationBanner />
        <PlatformGraceBanner />
        {isAdmin(user) && <BillingBanner />}
        <Outlet />
      </main>

      {/* Mobil: pastki navigatsiya — asosiy bo'limlar + «Menyu» varag'i */}
      <nav
        style={{ gridTemplateColumns: `repeat(${primary.length + (overflow.length ? 1 : 0)}, minmax(0, 1fr))` }}
        className="card-pop fixed inset-x-2 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 grid rounded-[26px] bg-white/95 p-1 backdrop-blur lg:hidden dark:bg-ink-900/95"
      >
        {primary.map(({ to, key, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={() => setMoreOpen(false)}
            className={({ isActive }) =>
              clsx(
                "relative flex min-w-0 flex-col items-center gap-0.5 rounded-2xl border-2 py-1.5 text-[10px] font-bold transition",
                isActive ? "border-ink-950 bg-sun text-ink-950" : "border-transparent text-zinc-500",
              )
            }
          >
            <span className="relative">
              <Icon className="size-5" />
              {badge(key) > 0 && (
                <span className="tabular absolute -top-1.5 -right-3 min-w-4 rounded-full border-[1.5px] border-ink-950 bg-coral px-1 text-center text-[10px] leading-[14px] font-extrabold text-ink-950">
                  {badge(key)}
                </span>
              )}
            </span>
            <span className="max-w-full truncate">{t(`nav.${key}`)}</span>
          </NavLink>
        ))}
        {overflow.length > 0 && (
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className={clsx(
              "flex min-w-0 flex-col items-center gap-0.5 rounded-2xl border-2 py-1.5 text-[10px] font-bold transition",
              overflowActive ? "border-ink-950 bg-sun text-ink-950" : "border-transparent text-zinc-500",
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
          <div className="absolute inset-x-0 bottom-0 rounded-t-[32px] border-t-2 border-[var(--line)] bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] dark:bg-ink-900">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-lg font-extrabold">{t("nav.more")}</p>
              <button type="button" onClick={() => setMoreOpen(false)} className="rounded-full border-2 border-[var(--line)] p-1.5" aria-label={t("common.cancel")}>
                <X className="size-5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {overflow.map(({ to, key, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setMoreOpen(false)}
                  className={({ isActive }) =>
                    clsx(
                      "flex flex-col items-center gap-2 rounded-2xl border-2 border-[var(--line)] px-2 py-4 text-center text-xs font-bold shadow-[2px_3px_0_var(--shade)]",
                      isActive ? "bg-sun text-ink-950" : "bg-mist dark:bg-ink-800",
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
    <div className="flex rounded-full border-2 border-[var(--line)] p-0.5 text-xs font-extrabold" data-lang={i18n.language}>
      {(["uz", "ru"] as const).map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => setLocale(l)}
          className={clsx(
            "rounded-full px-2 py-0.5 uppercase transition",
            loc === l ? "bg-sun text-ink-950" : "text-zinc-500",
          )}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
