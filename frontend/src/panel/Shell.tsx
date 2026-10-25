import { useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import {
  Boxes,
  LayoutDashboard,
  LogOut,
  Monitor,
  Moon,
  Package,
  ReceiptText,
  Settings as SettingsIcon,
  Sun,
  Truck,
  Users,
} from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { NavLink, Outlet } from "react-router";
import { currentLocale, setLocale } from "../shared/i18n";
import { getTheme, setTheme, type ThemeMode } from "../shared/theme";
import { Logo } from "../shared/ui";
import type { User } from "../shared/types";
import { isCourierOnly, useMe } from "./App";
import { setTokens } from "./session";

type NavItem = { to: string; key: string; icon: typeof Truck; end?: boolean };

const NAV: NavItem[] = [
  { to: "/", key: "dashboard", icon: LayoutDashboard, end: true },
  { to: "/deliveries", key: "deliveries", icon: Truck },
  { to: "/orders", key: "orders", icon: ReceiptText },
  { to: "/products", key: "products", icon: Package },
  { to: "/stock", key: "stock", icon: Boxes },
  { to: "/staff", key: "staff", icon: Users },
  { to: "/settings", key: "settings", icon: SettingsIcon },
];

/** Kuryer roli bo'lsa "Yetkazishlarim" ko'rinadi; faqat kuryer bo'lsa — faqat shu va buyurtmalar. */
function navFor(user: User): NavItem[] {
  if (isCourierOnly(user)) return NAV.filter((n) => n.key === "deliveries" || n.key === "orders");
  const courier = user.roles.includes("courier");
  return NAV.filter((n) => n.key !== "deliveries" || courier);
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

  const logout = () => {
    setTokens(null);
    qc.clear();
  };

  return (
    <div className="min-h-dvh lg:pl-64">
      {/* Desktop: yon panel */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-zinc-200/70 bg-white px-4 py-5 lg:flex dark:border-ink-800 dark:bg-ink-900">
        <Logo className="px-2" />
        <div className="mt-6 rounded-xl bg-mist px-3 py-2.5 dark:bg-ink-800">
          <p className="truncate text-sm font-semibold">{tenant.name}</p>
          <p className="truncate text-xs text-zinc-500">{user.full_name}</p>
        </div>
        <nav className="mt-6 flex flex-1 flex-col gap-1">
          {nav.map(({ to, key, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                clsx(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition",
                  isActive
                    ? "bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-200"
                    : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-ink-800",
                )
              }
            >
              <Icon className="size-[18px]" />
              {t(`nav.${key}`)}
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center gap-1 border-t border-zinc-200/70 pt-4 dark:border-ink-800">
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
        <Outlet />
      </main>

      {/* Mobil: pastki navigatsiya */}
      <nav
        style={{ gridTemplateColumns: `repeat(${nav.length}, minmax(0, 1fr))` }}
        className="fixed inset-x-0 bottom-0 z-20 grid border-t border-zinc-200/70 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden dark:border-ink-800 dark:bg-ink-900/95">
        {nav.map(({ to, key, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              clsx(
                "flex flex-col items-center gap-1 py-2 text-[10px] font-semibold",
                isActive ? "text-brand-600 dark:text-brand-300" : "text-zinc-500",
              )
            }
          >
            <Icon className="size-5" />
            <span className="max-w-full truncate px-0.5">{t(`nav.${key}`)}</span>
          </NavLink>
        ))}
      </nav>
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
