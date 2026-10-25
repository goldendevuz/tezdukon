// Mavzu boshqaruvi — Yorqin / Tungi / Sistema
export type ThemeMode = "light" | "dark" | "system";
const KEY = "theme";

export function getThemeMode(): ThemeMode {
  const v = localStorage.getItem(KEY);
  return v === "light" || v === "dark" || v === "system" ? v : "system";
}

function systemPrefersDark(): boolean {
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
}

/** Tanlangan rejim asosida <html> ga 'dark' klassini qo'yadi. */
export function applyTheme(mode: ThemeMode = getThemeMode()) {
  const dark = mode === "dark" || (mode === "system" && systemPrefersDark());
  const root = document.documentElement;
  root.classList.toggle("dark", dark);
  root.style.colorScheme = dark ? "dark" : "light";
}

export function setThemeMode(mode: ThemeMode) {
  localStorage.setItem(KEY, mode);
  applyTheme(mode);
  window.dispatchEvent(new CustomEvent("theme:change", { detail: { mode } }));
}

/** Ilova yuklanganda chaqiriladi — sistema o'zgarishini ham kuzatadi. */
export function initTheme() {
  applyTheme();
  window.matchMedia?.("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (getThemeMode() === "system") applyTheme("system");
  });
}

// ── Shrift o'lchami — butun loyiha bo'ylab (<html> root font-size, rem'lar shunga bog'liq) ──
export type FontScale = "sm" | "md" | "lg" | "xl";
const FKEY = "ui:fontScale";
const SCALE_PCT: Record<FontScale, string> = { sm: "90%", md: "100%", lg: "110%", xl: "120%" };

export function getFontScale(): FontScale {
  const v = localStorage.getItem(FKEY);
  return v === "sm" || v === "lg" || v === "xl" ? v : "md";
}

export function applyFontScale(scale: FontScale = getFontScale()) {
  document.documentElement.style.fontSize = SCALE_PCT[scale];
}

export function setFontScale(scale: FontScale) {
  localStorage.setItem(FKEY, scale);
  applyFontScale(scale);
  window.dispatchEvent(new CustomEvent("fontscale:change", { detail: { scale } }));
}

/** Ilova yuklanganda chaqiriladi. */
export function initFontScale() {
  applyFontScale();
}
