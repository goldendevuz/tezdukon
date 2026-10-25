/**
 * Sozlamalar — loyihaning barcha sozlamalari markazi.
 * Ko'rinish (mavzu + shrift o'lchami), yordam va qo'llanma.
 */
import { useState } from "react";
import type { ReactNode } from "react";
import { Sun, Moon, Monitor, Type, GraduationCap, Compass, LifeBuoy, Palette, Check } from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import { cn } from "@/lib/cmd";
import { getThemeMode, setThemeMode, getFontScale, setFontScale, type ThemeMode, type FontScale } from "@/lib/theme";
import { startTour } from "@/components/tour/TourHost";
import { openSupport } from "@/components/support/SupportModal";

function Card({ icon, title, sub, children }: { icon: ReactNode; title: string; sub?: string; children: ReactNode }) {
  return (
    <div className="bg-white border border-gray-200 rounded-2xl p-5">
      <div className="flex items-start gap-3 mb-4">
        <div className="w-10 h-10 rounded-xl bg-primary-50 text-primary-600 flex items-center justify-center shrink-0">{icon}</div>
        <div>
          <h2 className="font-semibold text-gray-900">{title}</h2>
          {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
        </div>
      </div>
      {children}
    </div>
  );
}

export default function SettingsPage() {
  const { user } = useAuthStore();
  const [theme, setTheme] = useState<ThemeMode>(getThemeMode());
  const [font, setFont] = useState<FontScale>(getFontScale());

  const chooseTheme = (m: ThemeMode) => { setThemeMode(m); setTheme(m); };
  const chooseFont = (f: FontScale) => { setFontScale(f); setFont(f); };

  const themes: { key: ThemeMode; label: string; icon: ReactNode }[] = [
    { key: "light", label: "Yorqin", icon: <Sun className="w-4 h-4" /> },
    { key: "dark", label: "Tungi", icon: <Moon className="w-4 h-4" /> },
    { key: "system", label: "Sistema", icon: <Monitor className="w-4 h-4" /> },
  ];
  const fonts: { key: FontScale; label: string; px: number }[] = [
    { key: "sm", label: "Kichik", px: 13 },
    { key: "md", label: "O'rta", px: 15 },
    { key: "lg", label: "Katta", px: 18 },
    { key: "xl", label: "Juda katta", px: 22 },
  ];

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto">
      <div className="mb-5">
        <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Sozlamalar</h1>
        <p className="text-gray-500 text-sm mt-0.5">Ilova ko'rinishi va shaxsiy afzalliklaringiz</p>
      </div>

      <div className="space-y-4">
        {/* Ko'rinish */}
        <Card icon={<Palette className="w-5 h-5" />} title="Ko'rinish" sub="Mavzu — bu qurilma uchun eslab qolinadi">
          <label className="text-xs font-medium text-gray-500 mb-2 block">Mavzu</label>
          <div className="grid grid-cols-3 gap-2 mb-5">
            {themes.map((t) => (
              <button key={t.key} onClick={() => chooseTheme(t.key)}
                className={cn("relative h-16 rounded-xl border flex flex-col items-center justify-center gap-1.5 text-sm font-medium transition-colors",
                  theme === t.key ? "border-primary-400 bg-primary-50 text-primary-700" : "border-gray-200 text-gray-600 hover:bg-gray-50")}>
                {theme === t.key && <Check className="w-3.5 h-3.5 absolute top-2 right-2 text-primary-600" />}
                {t.icon}{t.label}
              </button>
            ))}
          </div>

          {/* Shrift o'lchami — butun loyiha bo'ylab */}
          <div className="flex items-center gap-1.5 mb-2">
            <Type className="w-3.5 h-3.5 text-gray-400" />
            <label className="text-xs font-medium text-gray-500">Shrift o'lchami <span className="text-gray-300">— butun loyiha bo'ylab o'zgaradi</span></label>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {fonts.map((f) => (
              <button key={f.key} onClick={() => chooseFont(f.key)}
                className={cn("relative h-16 rounded-xl border flex flex-col items-center justify-center transition-colors",
                  font === f.key ? "border-primary-400 bg-primary-50" : "border-gray-200 hover:bg-gray-50")}>
                {font === f.key && <Check className="w-3.5 h-3.5 absolute top-2 right-2 text-primary-600" />}
                <span className={cn("font-bold leading-none", font === f.key ? "text-primary-700" : "text-gray-700")} style={{ fontSize: f.px }}>Aa</span>
                <span className={cn("text-[11px] mt-1", font === f.key ? "text-primary-600" : "text-gray-500")}>{f.label}</span>
              </button>
            ))}
          </div>
          <p className="text-xs text-gray-400 mt-2">Tanlash bilan darhol qo'llanadi va keyingi kirishda ham saqlanadi.</p>
        </Card>

        {/* Yordam va qo'llanma */}
        <Card icon={<GraduationCap className="w-5 h-5" />} title="Yordam va qo'llanma" sub="Tizim bilan tanishuv va qo'llab-quvvatlash">
          <div className="space-y-2">
            <button onClick={() => startTour("welcome")} className="w-full flex items-center gap-3 p-3 rounded-xl border border-gray-200 hover:bg-gray-50 text-left transition-colors">
              <Compass className="w-5 h-5 text-primary-600 shrink-0" />
              <span className="flex-1"><span className="block text-sm font-medium text-gray-900">Umumiy tanishuv (tur)</span><span className="block text-xs text-gray-400">Tizimning asosiy bo'limlari bilan tanishing</span></span>
            </button>
            <button onClick={() => openSupport()} className="w-full flex items-center gap-3 p-3 rounded-xl border border-gray-200 hover:bg-gray-50 text-left transition-colors">
              <LifeBuoy className="w-5 h-5 text-primary-600 shrink-0" />
              <span className="flex-1"><span className="block text-sm font-medium text-gray-900">Qo'llab-quvvatlash</span><span className="block text-xs text-gray-400">Telegram, qo'ng'iroq yoki email orqali bog'laning</span></span>
            </button>
          </div>
        </Card>

        {/* Hisob */}
        <Card icon={<span className="text-sm font-bold">{(user?.full_name || "?").split(" ").map((p) => p[0]).slice(0, 2).join("")}</span>} title="Hisob" sub="Joriy foydalanuvchi">
          <div className="flex items-center justify-between text-sm">
            <div>
              <p className="font-medium text-gray-900">{user?.full_name}</p>
              <p className="text-xs text-gray-400">{user?.role}</p>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
