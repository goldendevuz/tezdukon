// Backend sxemalari (backend/app/schemas) bilan mos

export type Locale = "uz" | "ru";

export type OrderStatus = "new" | "confirmed" | "delivering" | "delivered" | "cancelled";
export type PaymentMethod = "cash" | "card_transfer";
export type PaymentStatus = "unpaid" | "pending_check" | "paid";
export type Role = "owner" | "admin" | "operator" | "warehouse" | "cashier" | "courier";

export interface Tenant {
  id: number;
  slug: string;
  name: string;
  default_locale: Locale;
  bot_username: string | null;
  payment_card_number: string | null;
  payment_card_holder: string | null;
  delivery_fee: number;
  min_order_total: number;
  allow_negative_stock: boolean;
}

export interface User {
  id: number;
  phone: string;
  full_name: string;
  roles: Role[];
  locale: Locale;
  is_active: boolean;
  telegram_id: number | null;
}

export interface Category {
  id: number;
  name_uz: string;
  name_ru: string;
  sort: number;
  is_active: boolean;
}

export interface Product {
  id: number;
  category_id: number | null;
  brand_id: number | null;
  external_id: string | null;
  name_uz: string;
  name_ru: string;
  description_uz: string | null;
  description_ru: string | null;
  barcode: string | null;
  image_url: string | null;
  unit: "pcs" | "kg";
  pack_size: number;
  price: number;
  cost_price: number;
  is_active: boolean;
  show_in_shop: boolean;
  sort: number;
  stock: string | null;
}

export interface ShopProduct {
  id: number;
  category_id: number | null;
  name_uz: string;
  name_ru: string;
  description_uz: string | null;
  description_ru: string | null;
  image_url: string | null;
  unit: "pcs" | "kg";
  price: number;
  in_stock: boolean;
}

export interface StockRow {
  product_id: number;
  name_uz: string;
  name_ru: string;
  category_id: number | null;
  unit: "pcs" | "kg";
  qty: string;
  price: number;
  cost_price: number;
  counted: boolean;
  barcode: string | null;
}

export interface OrderItem {
  id: number;
  product_id: number | null;
  name: string;
  unit_price: number;
  qty: string;
  line_total: number;
}

export interface Order {
  id: number;
  number: number;
  status: OrderStatus;
  channel: string;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  has_receipt: boolean;
  contact_name: string;
  contact_phone: string;
  address: string;
  latitude: string | null;
  longitude: string | null;
  comment: string | null;
  courier: { id: number; full_name: string; phone: string } | null;
  subtotal: number;
  delivery_fee: number;
  total: number;
  created_at: string;
  confirmed_at: string | null;
  delivered_at: string | null;
  items: OrderItem[];
}

export interface Page<T> {
  items: T[];
  total: number;
}

export interface Dashboard {
  orders_today: number;
  revenue_today: number;
  new_orders: number;
  delivering: number;
  pending_payment_checks: number;
  products_without_price: number;
}

export interface TaskProgress {
  done: number;
  total: number;
}

export interface Task {
  key: string;
  link: string;
  title: Record<Locale, string>;
  summary: Record<Locale, string>;
  steps: Record<Locale, string[]>;
  tips: Record<Locale, string[]>;
  status: "open" | "done" | "dismissed";
  progress: TaskProgress | null;
  auto: boolean;
  per_user: boolean;
  completed_at: string | null;
  completed_by: string | null;
  assignees: { id: number; full_name: string }[];
  assigned_to_me: boolean;
}

export interface CategoryProgress {
  category_id: number | null;
  name_uz: string;
  name_ru: string;
  total: number;
  counted: number;
}

export interface StockProgress {
  total: number;
  counted: number;
  categories: CategoryProgress[];
}
