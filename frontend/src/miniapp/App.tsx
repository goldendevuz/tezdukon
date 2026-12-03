import { useQuery } from "@tanstack/react-query";
import { Store } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { createClient } from "../shared/api";
import type { BookingService, Order } from "../shared/types";
import { Spinner } from "../shared/ui";
import { initCart } from "./cart";
import { loadGuest, saveGuest } from "./guest";
import { BookingFlow } from "./pages/BookingFlow";
import { Catalog, type CatalogData } from "./pages/Catalog";
import { Checkout } from "./pages/Checkout";
import { MyOrders } from "./pages/MyOrders";
import { Success } from "./pages/Success";
import { resolveSlug, tg } from "./telegram";

export interface ShopInfo {
  cash_disabled: boolean;
  ask_address: boolean;
  slug: string;
  name: string;
  default_locale: "uz" | "ru";
  payment_card_number: string | null;
  payment_card_holder: string | null;
  online_payment: boolean;
  web_store_enabled: boolean;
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

const slugFromUrl = resolveSlug();
let token: string | null = !tg && slugFromUrl ? loadGuest(slugFromUrl) : null;
export const shopApi = createClient({
  getToken: () => token,
  // Mehmon tokeni eskirgan bo'lsa, keyingi buyurtmada yangisi olinadi
  onUnauthorized: () => {
    if (tg || !slugFromUrl) return;
    token = null;
    saveGuest(slugFromUrl, null);
  },
});

/** Brauzerda buyurtma berishdan oldin mehmon sessiyasini ochadi. */
export async function ensureSession(shopSlug: string): Promise<void> {
  if (token || tg) return;
  const res = await shopApi.post<{ access_token: string }>(`/api/shop/${shopSlug}/auth/guest`);
  token = res.access_token;
  saveGuest(shopSlug, token);
}

export type View = { name: "catalog" } | { name: "checkout" } | { name: "orders" } | { name: "booking" } | { name: "success"; order: Order };

const slug = slugFromUrl;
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
  // Navbat tabi faqat xizmat qo'shgan do'konlarda ko'rinadi
  const bookingServices = useQuery({
    queryKey: ["bk-services", slug],
    queryFn: () => shopApi.get<BookingService[]>(`${base}/booking/services`),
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
        <p className="font-semibold">{t(slug ? "shop.notFound" : "shop.openInTelegram")}</p>
      </div>
    );
  }
  if (!shop.data || !catalog.data) return <Spinner className="min-h-dvh items-center" />;

  const web = !tg && shop.data.web_store_enabled;
  const canOrder = !!auth.data || web;

  switch (view.name) {
    case "checkout":
      return (
        <Checkout
          shop={shop.data}
          customer={auth.data ?? null}
          canOrder={canOrder}
          products={products}
          onDone={(order) => setView({ name: "success", order })}
          onBack={() => setView({ name: "catalog" })}
        />
      );
    case "success":
      return <Success shop={shop.data} order={view.order} onContinue={() => setView({ name: "catalog" })} />;
    case "booking":
      return <BookingFlow base={base} onBack={() => setView({ name: "catalog" })} />;
    case "orders":
      return <MyOrders base={base} onBack={() => setView({ name: "catalog" })} />;
    default:
      return (
        <Catalog
          shop={shop.data}
          data={catalog.data}
          canOrder={!!auth.data || (web && !!token)}
          onCheckout={() => setView({ name: "checkout" })}
          onOrders={() => setView({ name: "orders" })}
          hasBooking={!!bookingServices.data?.length}
          onBooking={() => setView({ name: "booking" })}
        />
      );
  }
}
