/** So'rov keshi qurilmada saqlanadi: panel internet bo'lmasa ham oxirgi ma'lumot bilan ochiladi. */

import { dehydrate, hydrate, type DehydratedState, type QueryClient } from "@tanstack/react-query";
import { ownerId, subscribe } from "../session";
import { idbDelete, idbGet, idbSet } from "./idb";
import { flush, onShown, showPending } from "./outbox";
import { warm } from "./warm";

/** Faqat kundalik ish uchun kerakli ma'lumot. Ish haqi, hisobot va xarajatlar qurilmada saqlanmaydi. */
const KEEP = new Set([
  "me",
  "products",
  "categories",
  "stock",
  "stock-progress",
  "orders",
  "order",
  "dashboard",
  "users",
  "attendance",
  "tasks",
]);
const MAX_AGE = 14 * 24 * 60 * 60 * 1000;

const key = (owner: string) => `cache:v1:${owner}`;

async function restore(qc: QueryClient, owner: string) {
  const saved = await idbGet<DehydratedState>(key(owner));
  if (saved && ownerId() === owner) hydrate(qc, saved);
}

export const forgetCache = (owner: string) => idbDelete(key(owner));

export async function startCache(qc: QueryClient) {
  let owner = ownerId();
  let ready = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const persist = (): Promise<unknown> => {
    clearTimeout(timer);
    timer = undefined;
    if (!owner || !ready || ownerId() !== owner) return Promise.resolve();
    const state = dehydrate(qc, {
      shouldDehydrateQuery: (q) =>
        q.state.data !== undefined && KEEP.has(String(q.queryKey[0])) && Date.now() - q.state.dataUpdatedAt < MAX_AGE,
    });
    // JSON orqali: faqat oddiy qiymatlar qoladi
    return idbSet(key(owner), JSON.parse(JSON.stringify(state))).catch(() => undefined);
  };
  const schedule = () => {
    timer ??= setTimeout(() => void persist(), 1000);
  };
  qc.getQueryCache().subscribe(schedule);
  window.addEventListener("pagehide", () => void persist());
  onShown(persist);

  const open = async () => {
    ready = false;
    if (!owner) return;
    await restore(qc, owner).catch(() => undefined);
    ready = true;
    await showPending().catch(() => undefined);
    void warm(qc);
    void flush().catch(() => undefined);
  };

  subscribe(() => {
    const next = ownerId();
    if (next === owner) return;
    owner = next;
    // Boshqa hisobning ma'lumoti ekranda qolmasin
    qc.clear();
    void open();
  });
  setInterval(() => ready && void warm(qc), 5 * 60_000);
  window.addEventListener("online", () => ready && void warm(qc));
  await open();
}
