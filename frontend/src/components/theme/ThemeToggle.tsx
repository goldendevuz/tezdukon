import { useEffect, useState } from "react";
import { Sun, Moon, Monitor } from "lucide-react";
import { Menu, type MenuItem } from "@/components/ui";
import { getThemeMode, setThemeMode, type ThemeMode } from "@/lib/theme";

const OPTIONS: { mode: ThemeMode; label: string; icon: JSX.Element }[] = [
  { mode: "light", label: "Yorqin", icon: <Sun className="w-4 h-4" /> },
  { mode: "dark", label: "Tungi", icon: <Moon className="w-4 h-4" /> },
  { mode: "system", label: "Sistema", icon: <Monitor className="w-4 h-4" /> },
];

export function ThemeToggle() {
  const [mode, setMode] = useState<ThemeMode>(getThemeMode());
  useEffect(() => {
    const on = () => setMode(getThemeMode());
    window.addEventListener("theme:change", on);
    return () => window.removeEventListener("theme:change", on);
  }, []);

  const current = OPTIONS.find((o) => o.mode === mode) ?? OPTIONS[2];
  const items: MenuItem[] = [
    { header: "Mavzu" },
    ...OPTIONS.map((o) => ({
      id: o.mode,
      label: o.mode === mode ? `${o.label} ✓` : o.label,
      icon: o.icon,
      onSelect: () => setThemeMode(o.mode),
    })),
  ];

  return (
    <Menu
      align="right"
      items={items}
      trigger={({ toggle, open }) => (
        <button
          onClick={toggle}
          className="w-10 h-10 rounded-lg border bg-white flex items-center justify-center transition-colors hover:bg-gray-50"
          style={{ borderColor: "var(--border)", color: "var(--text-secondary)", ...(open ? { color: "var(--accent)" } : {}) }}
          title={`Mavzu: ${current.label}`}
        >
          {current.icon}
        </button>
      )}
    />
  );
}
