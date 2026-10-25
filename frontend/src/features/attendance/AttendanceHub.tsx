/**
 * Davomat markazi — 4 alohida kirish o'rniga bitta sahifa, view switcher bilan.
 * Mavjud komponentlar qayta ishlatiladi (logika o'zgarmaydi):
 *   Oylik grid (AttendanceMonthlyGrid) · Kunlik belgilash (AttendanceMarking) · Tarix (AttendancePage)
 */

import { lazy, Suspense } from "react";
import { CalendarRange, PencilLine, History } from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import { cn, useLocalPref } from "@/lib/cmd";

const AttendanceMonthlyGrid = lazy(() => import("./AttendanceMonthlyGrid"));
const AttendanceMarking = lazy(() => import("./AttendanceMarking"));
const AttendancePage = lazy(() => import("./AttendancePage"));

type View = "monthly" | "marking" | "history";

export default function AttendanceHub() {
  const { user } = useAuthStore();
  const isTeacher = user?.role === "TEACHER" || user?.role === "ASSISTANT_TEACHER";

  const tabs: { key: View; label: string; icon: React.ReactNode }[] = isTeacher
    ? [
        { key: "marking", label: "Kunlik belgilash", icon: <PencilLine className="w-4 h-4" /> },
        { key: "monthly", label: "Oylik jadval", icon: <CalendarRange className="w-4 h-4" /> },
      ]
    : [
        { key: "monthly", label: "Oylik jadval", icon: <CalendarRange className="w-4 h-4" /> },
        { key: "marking", label: "Kunlik belgilash", icon: <PencilLine className="w-4 h-4" /> },
        { key: "history", label: "Tarix", icon: <History className="w-4 h-4" /> },
      ];

  const [view, setView] = useLocalPref<View>("attendance:view", tabs[0].key);
  const active = tabs.some((t) => t.key === view) ? view : tabs[0].key;

  return (
    <div className="flex flex-col min-h-full">
      {/* Sub-header: sarlavha + view switcher */}
      <div className="bg-white border-b border-gray-100 px-4 md:px-6 pt-4 pb-0 shrink-0">
        <h1 className="text-2xl font-bold text-gray-900 tracking-tight mb-3">Davomat</h1>
        <div className="flex gap-1">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setView(t.key)}
              className={cn(
                "inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors",
                active === t.key ? "border-primary-600 text-primary-700" : "border-transparent text-gray-500 hover:text-gray-800",
              )}
            >
              {t.icon} {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tanlangan ko'rinish */}
      <div className="flex-1 min-h-0">
        <Suspense fallback={<div className="p-10 text-center text-gray-400 text-sm">Yuklanmoqda…</div>}>
          {active === "monthly" && <AttendanceMonthlyGrid />}
          {active === "marking" && <AttendanceMarking />}
          {active === "history" && <AttendancePage />}
        </Suspense>
      </div>
    </div>
  );
}
