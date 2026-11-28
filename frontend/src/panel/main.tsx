import "../index.css";
import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { initI18n } from "../shared/i18n";
import { applyTheme } from "../shared/theme";
import { App } from "./App";
import { createQueryClient, startOffline } from "./offline/start";
import { telegramLogin } from "./session";

applyTheme();
initI18n();

const queryClient = createQueryClient();

// Ilova qobig'i qurilmada saqlanadi — panel internetsiz ham ochiladi
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  void navigator.serviceWorker.register("/panel/sw.js");
}

void telegramLogin()
  .then(() => startOffline(queryClient))
  .finally(() => {
    createRoot(document.getElementById("root")!).render(
      <StrictMode>
        <QueryClientProvider client={queryClient}>
          <BrowserRouter basename="/panel">
            <App />
          </BrowserRouter>
        </QueryClientProvider>
      </StrictMode>,
    );
  });
