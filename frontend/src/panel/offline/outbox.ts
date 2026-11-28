/**
 * Offline navbat. Amal avval qurilmaga yoziladi, keyin yuboriladi; tarmoq bo'lmasa
 * navbatda qoladi. Har amalning o'z kaliti bor — server uni faqat bir marta bajaradi,
 * shuning uchun qayta yuborish xavfsiz.
 */

import type { QueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { ApiError } from "../../shared/api";
import type { Order, OrderStatus, PaymentMethod } from "../../shared/types";
import { api, ownerId } from "../session";
import { idbDelete, idbList, idbSet } from "./idb";
import { applyOptimistic } from "./optimistic";
import { uuid7 } from "./uuid7";

export type Op =
  | {
      kind: "order.create";
      body: {
        items: { product_id: string; qty: string }[];
        contact_name: string;
        contact_phone: string;
        address: string;
        comment: string | null;
        payment_method: PaymentMethod;
        expected_total: number;
      };
    }
  | { kind: "order.status"; orderId: string; status: OrderStatus }
  | { kind: "order.paid"; orderId: string }
  | { kind: "stock.bulk"; body: { mode: "count" | "receipt"; items: { product_id: string; qty: string; expires_on?: string }[] } }
  | {
      kind: "stock.movement";
      body: {
        product_id: string;
        kind: "receipt" | "writeoff" | "adjustment";
        qty: string;
        unit_cost: number | null;
        expires_on: string | null;
        note: string | null;
      };
    }
  | { kind: "attendance"; action: "check-in" | "check-out" };

export interface Entry {
  /** `Idempotency-Key` (UUIDv7 — navbat tartibi ham shu) */
  id: string;
  /** Amalni bajargan xodim: boshqa hisob uni yubormaydi */
  owner: string;
  op: Op;
  occurredAt: string;
  attempts: number;
  /** Ro'yxatda ko'rsatish uchun buyurtma raqami */
  number?: number;
  /** Natijasi ekrandagi (saqlangan) ma'lumotga yozilgan */
  shown?: boolean;
  /** Server rad etgan — xodim qayta yuboradi yoki o'chiradi */
  error?: { status: number; code: string; detail?: string };
}

interface State {
  online: boolean;
  syncing: boolean;
  entries: Entry[];
  /** Shu qurilmada boshqa hisoblarning yuborilmagan amallari */
  others: number;
  /** Navbatga tushmaydigan amal internet yo'qligi uchun bajarilmadi */
  needsInternet: boolean;
}

const PREFIX = "op:";
const TIMEOUT = 20_000;
/** Server shu xatolarni qaytarsa, holat allaqachon biz xohlagandek */
const ALREADY_DONE = new Set(["already_checked_in", "already_checked_out"]);

let state: State = { online: navigator.onLine, syncing: false, entries: [], others: 0, needsInternet: false };
const listeners = new Set<() => void>();
let client: QueryClient | null = null;
let persistCache: () => Promise<unknown> = () => Promise.resolve();

/** Kesh moduli: navbatdagi o'zgarish darhol diskka yozilishi uchun. */
export const onShown = (persist: () => Promise<unknown>) => (persistCache = persist);

function update(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
}

export function useSync(): State {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => state,
  );
}

export const setNeedsInternet = (needsInternet: boolean) => update({ needsInternet });

async function reload() {
  const all = await idbList<Entry>(PREFIX);
  const owner = ownerId();
  const entries = all.filter((e) => e.owner === owner);
  update({ entries, others: all.length - entries.length });
  return entries;
}

const save = (entry: Entry) => idbSet(PREFIX + entry.id, entry);
const remove = (id: string) => idbDelete(PREFIX + id);

/** Navbat bilan bir vaqtda faqat bitta joy ishlaydi (boshqa tablar ham). */
let chain: Promise<unknown> = Promise.resolve();
function locked<T>(task: () => Promise<T>): Promise<T> {
  if (navigator.locks) return navigator.locks.request("tz-outbox", task) as Promise<T>;
  const next = chain.then(task, task);
  chain = next.catch(() => undefined);
  return next;
}

/**
 * Navbatdagi amal natijasini ekranga va diskka yozadi — ilova darhol yopilsa ham
 * qayta ochilganda holat to'g'ri ko'rinadi. `shown` kirimning ikki marta qo'shilishini to'sadi.
 */
async function show(entry: Entry) {
  if (!client) return;
  applyOptimistic(client, entry);
  await persistCache();
  await save({ ...entry, shown: true });
}

/** Yuborish paytida ilova yopilgan amallar: tiklangan keshga ularni ham yozamiz. */
export function showPending(): Promise<void> {
  return locked(async () => {
    for (const entry of await reload()) {
      if (!entry.error && !entry.shown) await show(entry);
    }
    await reload();
  });
}

/** Bir obyektga tegishli amallar tartib bilan boradi: birinchisi rad etilsa, qolgani kutadi. */
function subject({ op, id }: Entry): string {
  if (op.kind === "order.status" || op.kind === "order.paid") return `order:${op.orderId}`;
  return op.kind === "attendance" ? "attendance" : id;
}

function request(op: Op): [method: "POST" | "PATCH", path: string, body: unknown] {
  switch (op.kind) {
    case "order.create":
      return ["POST", "/api/orders", op.body];
    case "order.status":
      return ["POST", `/api/orders/${op.orderId}/status`, { status: op.status }];
    case "order.paid":
      return ["PATCH", `/api/orders/${op.orderId}`, { payment_status: "paid" }];
    case "stock.bulk":
      return ["POST", "/api/stock/bulk", op.body];
    case "stock.movement":
      return ["POST", "/api/stock/movements", op.body];
    case "attendance":
      return ["POST", `/api/attendance/${op.action}`, {}];
  }
}

function send<T>(entry: Entry): Promise<T> {
  const [method, path, body] = request(entry.op);
  return api.send<T>(method, path, body, {
    headers: {
      "Idempotency-Key": entry.id,
      "X-Occurred-At": entry.occurredAt,
      "X-Sent-At": new Date().toISOString(),
    },
    signal: AbortSignal.timeout(TIMEOUT),
  });
}

/** Tarmoq yo'q yoki server vaqtincha javob bermayapti — keyin qayta urinamiz. */
function isTemporary(e: unknown): boolean {
  if (!(e instanceof ApiError)) return true; // fetch yiqildi yoki vaqt tugadi
  return e.status === 401 || e.status === 408 || e.status === 429 || e.status >= 500;
}

const rejection = (e: ApiError) => ({ status: e.status, code: e.code, detail: e.message });

/**
 * Amalni bajaradi. Server javobi bo'lsa — uni, navbatga qo'yilgan bo'lsa `null` qaytaradi.
 * Server rad etsa (onlayn holatda) odatdagidek `ApiError` tashlaydi.
 */
export function submit<T>(op: Op): Promise<T | null> {
  return locked(async () => {
    const owner = ownerId();
    if (!owner) throw new ApiError(401, "not_authenticated");
    const entry: Entry = { id: uuid7(), owner, op, occurredAt: new Date().toISOString(), attempts: 0 };
    if (op.kind === "order.status" || op.kind === "order.paid") {
      entry.number = client?.getQueryData<Order>(["order", op.orderId])?.number
        ?? client?.getQueriesData<{ items: Order[] }>({ queryKey: ["orders"] })
          .flatMap(([, page]) => page?.items ?? [])
          .find((o) => o.id === op.orderId)?.number;
    }
    // Avval diskka: so'rov yo'lda turganda ilova yopilsa ham amal yo'qolmaydi
    try {
      await save(entry);
    } catch {
      return send<T>(entry); // qurilma xotirasi yopiq (ba'zi maxfiy rejimlar) — faqat onlayn
    }
    const waiting = (await reload()).some(
      (e) => e.id !== entry.id && (!e.error || subject(e) === subject(entry)),
    );
    // Oldinda kutayotgan amal bo'lsa, tartib buzilmasligi uchun yangisi ham navbatda turadi
    if (navigator.onLine && !waiting) {
      try {
        const result = await send<T>(entry);
        await remove(entry.id);
        await reload();
        return result;
      } catch (e) {
        if (!isTemporary(e)) {
          await remove(entry.id);
          await reload();
          throw e;
        }
      }
    }
    await show(entry);
    await reload();
    setTimeout(() => void flush(), 0);
    return null;
  });
}

const AFFECTED = ["orders", "order", "dashboard", "stock", "stock-progress", "products", "attendance", "tasks", "payroll", "report"];

function refreshData() {
  AFFECTED.forEach((key) => void client?.invalidateQueries({ queryKey: [key] }));
}

/** Navbatdagi amallarni tartib bilan yuboradi. */
export function flush(): Promise<void> {
  return locked(async () => {
    const owner = ownerId();
    const entries = await reload();
    if (!owner || !navigator.onLine || !entries.some((e) => !e.error)) return;
    update({ syncing: true });
    const blocked = new Set<string>();
    let sent = 0;
    try {
      for (const entry of entries) {
        if (entry.error) blocked.add(subject(entry));
        if (blocked.has(subject(entry))) continue;
        // Yuborish paytida boshqa hisobga o'tilgan bo'lsa to'xtaymiz
        if (ownerId() !== owner) break;
        try {
          await send(entry);
          await remove(entry.id);
          sent++;
        } catch (e) {
          if (e instanceof ApiError && ALREADY_DONE.has(e.code)) {
            await remove(entry.id);
            sent++;
          } else if (e instanceof ApiError && (!isTemporary(e) || (e.status === 500 && entry.attempts >= 5))) {
            await save({ ...entry, error: rejection(e) });
            blocked.add(subject(entry));
          } else {
            await save({ ...entry, attempts: entry.attempts + 1 });
            break;
          }
        }
        await reload();
      }
    } finally {
      const left = await reload();
      update({ syncing: false });
      // Hammasi ketgach serverdagi haqiqiy holatni olamiz
      if (sent && !left.some((e) => !e.error)) refreshData();
    }
  });
}

export async function retry(id: string) {
  await locked(async () => {
    const entry = (await reload()).find((e) => e.id === id);
    if (!entry?.error) return;
    const { error, ...next } = entry;
    next.attempts = 0;
    // Xodim yangi narxga rozi bo'ldi
    if (error.code === "price_changed" && next.op.kind === "order.create") {
      next.op = { ...next.op, body: { ...next.op.body, expected_total: Number(error.detail) } };
    }
    // Juda eski amal faqat xodim tasdig'i bilan, hozirgi vaqtda yuboriladi
    if (error.code === "operation_too_old") next.occurredAt = new Date().toISOString();
    await save(next);
  });
  await flush();
}

export async function discard(id: string) {
  await locked(async () => {
    await remove(id);
    await reload();
  });
  refreshData();
  await flush();
}

export function startOutbox(queryClient: QueryClient) {
  client = queryClient;
  const connectivity = () => {
    update({ online: navigator.onLine, needsInternet: false });
    void flush().catch(() => undefined);
  };
  window.addEventListener("online", connectivity);
  window.addEventListener("offline", connectivity);
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && connectivity());
  // «online» hodisasi kelmasa ham (server qaytdi, tarmoq o'zgarmagan) davriy urinamiz
  setInterval(() => void flush().catch(() => undefined), 20_000);
  connectivity();
}
