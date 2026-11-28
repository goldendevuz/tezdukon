import { useQuery } from "@tanstack/react-query";
import { Store } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { createClient } from "../shared/api";
import type { Order } from "../shared/types";
import { Spinner } from "../shared/ui";
import { initCart } from "./cart";
import { Catalog, type CatalogData } from "./pages/Catalog";
import { Checkout } from "./pages/Checkout";
import { MyOrders } from "./pages/MyOrders";
import { Success } from "./pages/Success";
import { resolveSlug, tg } from "./telegram";

export interface ShopInfo {
  slug: string;
  name: string;
  default_locale: "uz" | "ru";
  payment_card_number: string | null;
  payment_card_holder: string | null;
  online_payment: boolean;
  delivery_fee: number;
  free_delivery_km: number | null;
  delivery_note_uz: string | null;
  delivery_note_ru: string | null;
  min_order_total: number;
}

export interface CustomerInfo {
  id: string;
  full_name: string;
  phone: string | null;
  address: string | null;
  locale: "uz" | "ru";
}

let token: string | null = null;
export const shopApi = createClient({ getToken: () => token });

export type View = { name: "catalog" } | { name: "checkout" } | { name: "orders" } | { name: "success"; order: Order };

const slug = resolveSlug();
if (slug) initCart(slug);

export function App() {
  const { t } = useTranslation();
  const [view, setView] = useState<View>({ name: "catalog" });
  const base = `/api/shop/${slug}`;

  const shop = useQuery({
    queryKey: ["shop", slug],
    queryFn: () => shopApi.get<ShopInfo>(base),
    enabled: !!slug,
  });
  const catalog = useQuery({
    queryKey: ["catalog", slug],
    queryFn: () => shopApi.get<CatalogData>(`${base}/catalog`),
    enabled: !!slug,
  });
  const auth = useQuery({
    queryKey: ["auth", slug],
    queryFn: async () => {
      const res = await shopApi.post<{ access_token: string; customer: CustomerInfo }>(`${base}/auth`, {
        init_data: tg!.initData,
      });
      token = res.access_token;
      return res.customer;
    },
    enabled: !!slug && !!tg,
    staleTime: Infinity,
  });

  // Telegram "Orqaga" tugmasi — katalogdan boshqa ekranlarda
  useEffect(() => {
    const button = tg?.BackButton;
    if (!button) return;
    const back = () => setView({ name: "catalog" });
    if (view.name === "catalog") button.hide();
    else button.show();
    button.onClick(back);
    return () => button.offClick(back);
  }, [view.name]);

  useEffect(() => {
    if (shop.data) document.title = shop.data.name;
  }, [shop.data]);

  const products = useMemo(
    () => new Map((catalog.data?.products ?? []).map((p) => [p.id, p])),
    [catalog.data],
  );

  if (!slug || shop.isError) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 p-8 text-center">
        <Store className="size-12 text-[var(--mx-hint)]" />
        <p className="font-semibold">{t("shop.openInTelegram")}</p>
      </div>
    );
  }
  if (!shop.data || !catalog.data) return <Spinner className="min-h-dvh items-center" />;

  const canOrder = !!auth.data;

  switch (view.name) {
    case "checkout":
      return (
        <Checkout
          shop={shop.data}
          customer={auth.data ?? null}
          products={products}
          onDone={(order) => setView({ name: "success", order })}
          onBack={() => setView({ name: "catalog" })}
        />
      );
    case "success":
      return <Success shop={shop.data} order={view.order} onContinue={() => setView({ name: "catalog" })} />;
    case "orders":
      return <MyOrders base={base} onBack={() => setView({ name: "catalog" })} />;
    default:
      return (
        <Catalog
          shop={shop.data}
          data={catalog.data}
          canOrder={canOrder}
          onCheckout={() => setView({ name: "checkout" })}
          onOrders={() => setView({ name: "orders" })}
        />
      );
  }
}
