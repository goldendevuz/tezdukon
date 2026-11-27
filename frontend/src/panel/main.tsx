import "../index.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { ApiError } from "../shared/api";
import { initI18n } from "../shared/i18n";
import { applyTheme } from "../shared/theme";
import { App } from "./App";
import { telegramLogin } from "./session";

applyTheme();
initI18n();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: (count, err) => !(err instanceof ApiError && err.status < 500) && count < 2,
    },
  },
});

void telegramLogin().finally(() => {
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
