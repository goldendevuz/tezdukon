import { MutationCache, QueryClient } from "@tanstack/react-query";
import { ApiError } from "../../shared/api";
import { ownerId, setTokens } from "../session";
import { forgetCache, startCache } from "./cache";
import { setNeedsInternet, startOutbox } from "./outbox";

export function createQueryClient() {
  return new QueryClient({
    // Navbatga tushmaydigan amal (narx, xodim, sozlama...) tarmoqsiz bajarilmaganini aytamiz
    mutationCache: new MutationCache({
      onError: (error) => {
        // `fetch` tarmoqsiz TypeError tashlaydi; serverning rad javobi — ApiError
        if (error instanceof TypeError || !navigator.onLine) setNeedsInternet(true);
      },
      onSuccess: () => setNeedsInternet(false),
    }),
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        // Kesh o'chirilmasin: oflaynda ochilmagan sahifa ham ma'lumotini topadi
        gcTime: Infinity,
        retry: (count, err) => !(err instanceof ApiError && err.status < 500) && count < 2,
      },
      // «online» rejimi oflaynda amalni jim to'xtatib qo'yadi — navbatni o'zimiz boshqaramiz
      mutations: { networkMode: "always" },
    },
  });
}

/** Saqlangan keshni tiklaydi va navbatni ishga tushiradi. Xotira javob bermasa ham panel ochiladi. */
export async function startOffline(qc: QueryClient) {
  if (!("indexedDB" in window)) return;
  // Joy tanqisligida brauzer navbatni o'chirib yubormasin
  void navigator.storage?.persist?.().catch(() => false);
  startOutbox(qc);
  await Promise.race([startCache(qc), new Promise((resolve) => setTimeout(resolve, 2000))]).catch(() => undefined);
}

/** Chiqish: qurilmadagi kesh o'chadi, yuborilmagan amallar saqlanib qoladi. */
export async function logout(qc: QueryClient) {
  const owner = ownerId();
  setTokens(null);
  qc.clear();
  if (owner) await forgetCache(owner).catch(() => undefined);
}
