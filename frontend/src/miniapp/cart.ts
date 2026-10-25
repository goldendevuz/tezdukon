import { useSyncExternalStore } from "react";

export type Cart = Record<number, number>; // product_id -> miqdor

let slug = "";
let cart: Cart = {};
const listeners = new Set<() => void>();

const key = () => `tz.cart.${slug}`;

export function initCart(tenantSlug: string) {
  slug = tenantSlug;
  try {
    cart = JSON.parse(localStorage.getItem(key()) ?? "{}") as Cart;
  } catch {
    cart = {};
  }
}

function commit(next: Cart) {
  cart = next;
  try {
    localStorage.setItem(key(), JSON.stringify(cart));
  } catch {
    /* xotira yopiq bo'lsa savat faqat sessiyada yashaydi */
  }
  listeners.forEach((fn) => fn());
}

export function setQty(productId: number, qty: number) {
  const next = { ...cart };
  if (qty <= 0) delete next[productId];
  else next[productId] = Math.round(qty * 1000) / 1000;
  commit(next);
}

export function clearCart() {
  commit({});
}

export function useCart(): Cart {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => cart,
  );
}
