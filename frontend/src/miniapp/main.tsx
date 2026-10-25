import "./miniapp.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { initI18n } from "../shared/i18n";
import { App } from "./App";
import { tg } from "./telegram";

if (tg) {
  document.documentElement.classList.add("tg");
  tg.ready();
  tg.expand();
  tg.disableVerticalSwipes?.();
}

const lang = tg?.initDataUnsafe.user?.language_code ?? navigator.language;
initI18n(lang.startsWith("ru") ? "ru" : "uz");

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 60_000, retry: 1 } } });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
