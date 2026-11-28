import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
// @ts-expect-error — generator oddiy JavaScript
import { PAGES } from "./tools/pages.mjs";

/** Dev server: /panel/... va /app/... chuqur havolalari tegishli SPA'ga tushsin (productionda buni nginx qiladi). */
function spaFallback(): Plugin {
  return {
    name: "tezdukon-spa-fallback",
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const url = req.url ?? "";
        const path = url.split("?")[0];
        if (path.startsWith("/s/")) req.url = `/app/index.html${url.slice(path.length)}`;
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

/**
 * Panel service worker'i: `sw/panel-sw.js` ga shu build'ning fayllar ro'yxati yoziladi,
 * shuning uchun panel birinchi ochilishdan keyin internetsiz ham ishga tushadi.
 */
function panelServiceWorker(): Plugin {
  const template = resolve(import.meta.dirname, "sw/panel-sw.js");
  const publicFiles = ["logo.svg", "favicon.ico", "favicon-48.png", "icon-192.png", "apple-touch-icon.png", "site.webmanifest"];
  return {
    name: "tezdukon-panel-sw",
    apply: "build",
    generateBundle: {
      order: "post",
      handler(_, bundle) {
        const files = new Set<string>();
        const visit = (name: string) => {
          const chunk = bundle[name];
          if (chunk?.type !== "chunk" || files.has(name)) return;
          files.add(name);
          chunk.imports.forEach(visit);
          chunk.viteMetadata?.importedCss.forEach((f) => files.add(f));
        };
        const panel = resolve(import.meta.dirname, "panel/index.html");
        Object.values(bundle).forEach((c) => c.type === "chunk" && c.facadeModuleId === panel && visit(c.fileName));
        if (!files.size) this.error("panel kirish fayli topilmadi");
        Object.keys(bundle).filter((f) => f.endsWith(".woff2")).forEach((f) => files.add(f));
        const list = ["panel/index.html", ...[...files].sort(), ...publicFiles].map((f) => `/${f}`);
        const source = readFileSync(template, "utf8");
        const html = bundle["panel/index.html"];
        const version = createHash("sha256")
          .update(source + list.join() + (html?.type === "asset" ? String(html.source) : ""))
          .digest("hex")
          .slice(0, 12);
        this.emitFile({
          type: "asset",
          fileName: "panel/sw.js",
          source: source.replace("__VERSION__", version).replace("__FILES__", JSON.stringify(list)),
        });
      },
    },
  };
}

/** Sayt sahifalari (`tools/landing.mjs` yaratadi): bosh sahifa, ichki sahifalar va 404 — har tilda. */
function sitePages(): Record<string, string> {
  const files = ["", "ru/", "en/"].flatMap((lang) => [
    `${lang}index.html`,
    `${lang}404.html`,
    ...Object.keys(PAGES).map((slug) => `${lang}${slug}/index.html`),
  ]);
  return Object.fromEntries(files.map((f) => [f.replace(/\W+/g, "_"), resolve(import.meta.dirname, f)]));
}

// Bitta loyiha — uch sahifa: landing (/), xodimlar paneli (/panel), Telegram Mini App (/app)
export default defineConfig({
  plugins: [react(), tailwindcss(), spaFallback(), panelServiceWorker()],
  build: {
    rollupOptions: {
      input: {
        ...sitePages(),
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
