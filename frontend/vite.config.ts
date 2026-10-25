import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Bitta loyiha — uch sahifa: landing (/), xodimlar paneli (/panel), Telegram Mini App (/app)
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      input: {
        landing: resolve(import.meta.dirname, "index.html"),
        panel: resolve(import.meta.dirname, "panel/index.html"),
        app: resolve(import.meta.dirname, "app/index.html"),
      },
    },
  },
  server: {
    proxy: {
      "/api": process.env.API_URL ?? "http://localhost:8000",
      "/tg": process.env.API_URL ?? "http://localhost:8000",
    },
  },
});
