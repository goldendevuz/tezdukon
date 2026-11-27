import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

/** Dev server: /panel/... va /app/... chuqur havolalari tegishli SPA'ga tushsin (productionda buni nginx qiladi). */
function spaFallback(): Plugin {
  return {
    name: "tezdukon-spa-fallback",
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const url = req.url ?? "";
        const path = url.split("?")[0];
        for (const base of ["/panel", "/app"]) {
          if (path.startsWith(`${base}/`) && !path.includes(".") && path !== `${base}/`) {
            req.url = `${base}/index.html${url.slice(path.length)}`;
          }
        }
        next();
      });
    },
  };
}

// Bitta loyiha — uch sahifa: landing (/), xodimlar paneli (/panel), Telegram Mini App (/app)
export default defineConfig({
  plugins: [react(), tailwindcss(), spaFallback()],
  build: {
    rollupOptions: {
      input: {
        landing: resolve(import.meta.dirname, "index.html"),
        landingRu: resolve(import.meta.dirname, "ru/index.html"),
        landingEn: resolve(import.meta.dirname, "en/index.html"),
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
