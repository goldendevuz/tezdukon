import type { Config } from "tailwindcss";

/**
 * BogchaCRM dizayn tizimi — oklch tokenlari Tailwind palitrasiga moslangan.
 * Mavjud sahifalardagi gray va blue klasslari avtomatik yangi ko'rinishga o'tadi.
 * `<alpha-value>` opacity modifikatorlarini (bg-gray-50/40) saqlaydi.
 */
const a = "<alpha-value>";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        sans: ["'Plus Jakarta Sans'", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "sans-serif"],
      },

      colors: {
        // ── Neytral (hue 260) ──
        gray: {
          50:  `oklch(0.985 0.003 260 / ${a})`,
          100: `oklch(0.96 0.004 260 / ${a})`,
          200: `oklch(0.92 0.005 260 / ${a})`,
          300: `oklch(0.86 0.008 260 / ${a})`,
          400: `oklch(0.65 0.01 260 / ${a})`,
          500: `oklch(0.58 0.015 260 / ${a})`,
          600: `oklch(0.5 0.02 260 / ${a})`,
          700: `oklch(0.38 0.02 260 / ${a})`,
          800: `oklch(0.28 0.03 260 / ${a})`,
          900: `oklch(0.2 0.02 260 / ${a})`,
          950: `oklch(0.15 0.02 260 / ${a})`,
        },

        // ── Accent (hue 270) — asosiy brend rangi ──
        blue: {
          50:  `oklch(0.972 0.015 262 / ${a})`,
          100: `oklch(0.93 0.045 262 / ${a})`,
          200: `oklch(0.86 0.08 262 / ${a})`,
          300: `oklch(0.77 0.12 262 / ${a})`,
          400: `oklch(0.66 0.15 262 / ${a})`,
          500: `oklch(0.58 0.16 262 / ${a})`,
          600: `oklch(0.53 0.17 262 / ${a})`,
          700: `oklch(0.46 0.16 262 / ${a})`,
          800: `oklch(0.4 0.14 262 / ${a})`,
          900: `oklch(0.33 0.11 262 / ${a})`,
        },
        indigo: {
          50:  `oklch(0.97 0.015 275 / ${a})`,
          100: `oklch(0.92 0.04 275 / ${a})`,
          200: `oklch(0.86 0.07 275 / ${a})`,
          600: `oklch(0.55 0.18 275 / ${a})`,
          700: `oklch(0.48 0.2 275 / ${a})`,
        },

        // ── Success (hue 155) ──
        green: {
          50:  `oklch(0.965 0.02 155 / ${a})`,
          100: `oklch(0.92 0.04 155 / ${a})`,
          200: `oklch(0.86 0.07 155 / ${a})`,
          300: `oklch(0.8 0.1 155 / ${a})`,
          400: `oklch(0.72 0.14 155 / ${a})`,
          500: `oklch(0.65 0.17 155 / ${a})`,
          600: `oklch(0.58 0.16 155 / ${a})`,
          700: `oklch(0.5 0.14 155 / ${a})`,
          800: `oklch(0.42 0.12 155 / ${a})`,
        },
        emerald: {
          50:  `oklch(0.965 0.02 160 / ${a})`,
          100: `oklch(0.92 0.04 160 / ${a})`,
          200: `oklch(0.86 0.07 160 / ${a})`,
          400: `oklch(0.72 0.14 160 / ${a})`,
          500: `oklch(0.65 0.17 160 / ${a})`,
          600: `oklch(0.58 0.16 160 / ${a})`,
          700: `oklch(0.5 0.14 160 / ${a})`,
        },
        teal: {
          50:  `oklch(0.965 0.02 185 / ${a})`,
          100: `oklch(0.92 0.04 185 / ${a})`,
          500: `oklch(0.65 0.14 185 / ${a})`,
          600: `oklch(0.58 0.13 185 / ${a})`,
          700: `oklch(0.5 0.11 185 / ${a})`,
        },

        // ── Danger (hue 25) ──
        red: {
          50:  `oklch(0.965 0.02 25 / ${a})`,
          100: `oklch(0.93 0.04 25 / ${a})`,
          200: `oklch(0.88 0.07 25 / ${a})`,
          300: `oklch(0.8 0.12 25 / ${a})`,
          400: `oklch(0.68 0.18 25 / ${a})`,
          500: `oklch(0.6 0.22 25 / ${a})`,
          600: `oklch(0.55 0.21 25 / ${a})`,
          700: `oklch(0.48 0.18 25 / ${a})`,
          800: `oklch(0.4 0.15 25 / ${a})`,
        },
        rose: {
          50:  `oklch(0.965 0.02 15 / ${a})`,
          100: `oklch(0.93 0.04 15 / ${a})`,
          200: `oklch(0.88 0.07 15 / ${a})`,
          300: `oklch(0.8 0.12 15 / ${a})`,
          500: `oklch(0.6 0.22 15 / ${a})`,
          600: `oklch(0.55 0.21 15 / ${a})`,
          700: `oklch(0.48 0.18 15 / ${a})`,
        },

        // ── Warning (hue 80) ──
        amber: {
          50:  `oklch(0.98 0.02 80 / ${a})`,
          100: `oklch(0.95 0.04 80 / ${a})`,
          200: `oklch(0.9 0.08 80 / ${a})`,
          300: `oklch(0.85 0.11 80 / ${a})`,
          400: `oklch(0.78 0.15 80 / ${a})`,
          500: `oklch(0.75 0.15 80 / ${a})`,
          600: `oklch(0.65 0.14 80 / ${a})`,
          700: `oklch(0.55 0.12 80 / ${a})`,
        },
        yellow: {
          50:  `oklch(0.98 0.02 90 / ${a})`,
          100: `oklch(0.95 0.04 90 / ${a})`,
          200: `oklch(0.9 0.08 90 / ${a})`,
          500: `oklch(0.78 0.15 90 / ${a})`,
          600: `oklch(0.65 0.14 90 / ${a})`,
          700: `oklch(0.55 0.12 90 / ${a})`,
        },
        orange: {
          50:  `oklch(0.97 0.02 55 / ${a})`,
          100: `oklch(0.93 0.05 55 / ${a})`,
          500: `oklch(0.7 0.17 55 / ${a})`,
          600: `oklch(0.62 0.16 55 / ${a})`,
          700: `oklch(0.54 0.14 55 / ${a})`,
        },

        // ── Info / Purple ──
        sky: {
          50:  `oklch(0.97 0.015 240 / ${a})`,
          100: `oklch(0.93 0.03 240 / ${a})`,
          500: `oklch(0.65 0.15 240 / ${a})`,
          600: `oklch(0.58 0.14 240 / ${a})`,
          700: `oklch(0.5 0.12 240 / ${a})`,
        },
        cyan: {
          50:  `oklch(0.97 0.015 220 / ${a})`,
          100: `oklch(0.93 0.03 220 / ${a})`,
          600: `oklch(0.58 0.13 220 / ${a})`,
          700: `oklch(0.5 0.11 220 / ${a})`,
        },
        purple: {
          50:  `oklch(0.97 0.02 300 / ${a})`,
          100: `oklch(0.92 0.05 300 / ${a})`,
          200: `oklch(0.86 0.08 300 / ${a})`,
          500: `oklch(0.65 0.18 300 / ${a})`,
          600: `oklch(0.58 0.2 300 / ${a})`,
          700: `oklch(0.5 0.18 300 / ${a})`,
        },
        pink: {
          50:  `oklch(0.97 0.02 340 / ${a})`,
          100: `oklch(0.93 0.05 340 / ${a})`,
          600: `oklch(0.58 0.19 340 / ${a})`,
          700: `oklch(0.5 0.17 340 / ${a})`,
        },

        // Semantik aliaslar
        primary: {
          50:  `oklch(0.972 0.015 262 / ${a})`,
          100: `oklch(0.93 0.045 262 / ${a})`,
          200: `oklch(0.86 0.08 262 / ${a})`,
          300: `oklch(0.77 0.12 262 / ${a})`,
          400: `oklch(0.66 0.15 262 / ${a})`,
          500: `oklch(0.58 0.16 262 / ${a})`,
          600: `oklch(0.53 0.17 262 / ${a})`,
          700: `oklch(0.46 0.16 262 / ${a})`,
          800: `oklch(0.4 0.14 262 / ${a})`,
          900: `oklch(0.33 0.11 262 / ${a})`,
        },
        success: { 50: `oklch(0.965 0.02 155 / ${a})`, 500: `oklch(0.65 0.17 155 / ${a})` },
        danger:  { 50: `oklch(0.965 0.02 25 / ${a})`,  500: `oklch(0.6 0.22 25 / ${a})` },
        warning: { 50: `oklch(0.98 0.02 80 / ${a})`,   500: `oklch(0.78 0.15 80 / ${a})` },

        // Sidebar (maketdagi to'q ko'k-kulrang)
        sidebar: {
          DEFAULT: `oklch(0.22 0.03 260 / ${a})`,
          hover:   `oklch(0.28 0.03 260 / ${a})`,
          active:  `oklch(0.35 0.08 260 / ${a})`,
          text:    `oklch(0.85 0.01 260 / ${a})`,
          label:   `oklch(0.55 0.02 260 / ${a})`,
          border:  `oklch(0.3 0.03 260 / ${a})`,
        },
      },

      boxShadow: {
        sm: "0 1px 2px oklch(0.2 0.02 260 / 0.05)",
        DEFAULT: "0 1px 2px oklch(0.2 0.02 260 / 0.05)",
        md: "0 4px 12px oklch(0.2 0.02 260 / 0.08)",
        lg: "0 8px 30px oklch(0.2 0.02 260 / 0.12)",
        xl: "0 20px 60px oklch(0.2 0.02 260 / 0.15)",
        "2xl": "0 24px 70px oklch(0.2 0.02 260 / 0.18)",
      },

      borderRadius: {
        lg: "8px",
        xl: "12px",
        "2xl": "16px",
        "3xl": "20px",
      },

      transitionTimingFunction: {
        ds: "cubic-bezier(0.4, 0, 0.2, 1)",
      },
    },
  },
  plugins: [],
} satisfies Config;
