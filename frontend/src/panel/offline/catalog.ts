import type { Page, Product } from "../../shared/types";
import { api } from "../session";

const SIZE = 500;

/** To'liq katalog — buyurtma kiritishda qidiruv qurilmaning o'zida ishlaydi. */
export const catalogQuery = {
  queryKey: ["products", "catalog"],
  queryFn: async (): Promise<Product[]> => {
    const all: Product[] = [];
    for (;;) {
      const page = await api.get<Page<Product>>(`/api/products?limit=${SIZE}&offset=${all.length}`);
      all.push(...page.items);
      if (!page.items.length || all.length >= page.total) return all;
    }
  },
};
