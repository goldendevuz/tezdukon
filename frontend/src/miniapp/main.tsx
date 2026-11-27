import "./miniapp.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { initI18n } from "../shared/i18n";
import { App } from "./App";
import { tg } from "./telegram";

// Do'kon o'z palitrasida ishlaydi; Telegram'dan faqat yorug'/qorong'i rejim olinadi
const dark = tg ? tg.colorScheme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
document.documentElement.classList.toggle("mx-dark", dark);

if (tg) {
  document.documentElement.classList.add("tg");
  tg.setHeaderColor?.("#6a42e6");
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
