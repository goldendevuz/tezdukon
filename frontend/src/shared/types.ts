// Backend sxemalari (backend/app/schemas) bilan mos

export type Locale = "uz" | "ru";

export type OrderStatus = "new" | "confirmed" | "delivering" | "delivered" | "cancelled";
export type PaymentMethod = "cash" | "card_transfer" | "online";
export type PaymentStatus = "unpaid" | "pending_check" | "paid";
export type Role = "owner" | "admin" | "operator" | "warehouse" | "cashier" | "courier" | "barber";

export type BusinessType = "shop" | "barbershop";

export interface Tenant {
  id: string;
  slug: string;
  name: string;
  business_type: BusinessType;
  default_locale: Locale;
  bot_username: string | null;
  payment_card_number: string | null;
  payment_card_holder: string | null;
  online_payment: boolean;
  cash_disabled: boolean;
  ask_address: boolean;
  web_store_enabled: boolean;
  web_url: string;
  moderation: "pending" | "approved" | "rejected";
  moderation_note: string | null;
  own_inpay: boolean;
  platform_available: boolean;
  platform_fee_percent: number;
  platform_until: string | null;
  online_payment_disabled: boolean;
  delivery_fee: number;
  free_delivery_km: number | null;
  delivery_note_uz: string | null;
  delivery_note_ru: string | null;
  min_order_total: number;
  allow_negative_stock: boolean;
  work_days_per_month: number;
  timezone: string;
}

export interface User {
  id: string;
  phone: string;
  full_name: string;
  roles: Role[];
  locale: Locale;
  is_active: boolean;
  telegram_id: number | null;
}

export interface Category {
  id: string;
  name_uz: string;
  name_ru: string;
  sort: number;
  is_active: boolean;
}

export interface Product {
  id: string;
  category_id: string | null;
  brand_id: string | null;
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
  id: string;
  category_id: string | null;
  name_uz: string;
  name_ru: string;
  description_uz: string | null;
  description_ru: string | null;
  image_url: string | null;
  unit: "pcs" | "kg";
  price: number;
  in_stock: boolean;
  stock_status: "in" | "out" | "unknown";
  stock_qty: number | null;
}

export interface StockRow {
  product_id: string;
  name_uz: string;
  name_ru: string;
  category_id: string | null;
  unit: "pcs" | "kg";
  qty: string;
  price: number;
  cost_price: number;
  counted: boolean;
  barcode: string | null;
}

export interface OrderItem {
  id: string;
  product_id: string | null;
  name: string;
  unit_price: number;
  qty: string;
  line_total: number;
}

export interface Order {
  id: string;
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
  courier: { id: string; full_name: string; phone: string } | null;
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
  expected_today: number;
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
  assignees: { id: string; full_name: string }[];
  assigned_to_me: boolean;
}

export interface CategoryProgress {
  category_id: string | null;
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

// ─── Davomat, ish haqi, hisobot ───────────────────────────────

export interface AttendanceRecord {
  id: string;
  user_id: string;
  work_date: string;
  check_in: string | null;
  check_out: string | null;
  note: string | null;
}

export interface AttendanceToday {
  work_date: string;
  check_in: string | null;
  check_out: string | null;
}

export interface SalaryTerms {
  base_salary: number;
  per_delivery_bonus: number;
  revenue_percent: string;
}

export interface PayrollRow {
  user_id: string;
  full_name: string;
  roles: Role[];
  is_active: boolean;
  terms: SalaryTerms;
  days_worked: number;
  hours_worked: number;
  base_earned: number;
  deliveries: number;
  delivered_revenue: number;
  kpi: number;
  bonus: number;
  penalty: number;
  advance: number;
  payout: number;
  total_earned: number;
  due: number;
}

export interface Payroll {
  month: string;
  work_days_per_month: number;
  rows: PayrollRow[];
  total_earned: number;
  total_due: number;
}

export type PayrollKind = "bonus" | "penalty" | "advance" | "payout";

export interface PayrollEntry {
  id: string;
  user_id: string;
  month: string;
  kind: PayrollKind;
  amount: number;
  note: string | null;
  created_at: string;
}

export type ExpenseCategory = "fuel" | "salary" | "rent" | "packaging" | "repair" | "other";

export interface Expense {
  id: string;
  spent_on: string;
  category: ExpenseCategory;
  amount: number;
  note: string | null;
  created_at: string;
}

export interface DailyReport {
  date: string;
  orders_created: number;
  orders_cancelled: number;
  delivered: number;
  revenue_delivered: number;
  cash_collected: number;
  card_collected: number;
  unpaid_delivered: number;
  expenses_total: number;
  net_cash: number;
  expenses: Expense[];
  couriers: { user_id: string | null; name: string | null; delivered: number; cash: number }[];
  present: number;
  staff_total: number;
}

export interface SubscriptionPayment {
  id: string;
  months: number;
  amount: number;
  status: "pending" | "paid" | "failed" | "canceled";
  checkout_url: string | null;
  created_at: string;
  paid_at: string | null;
  period_end: string | null;
}

export interface Billing {
  enabled: boolean;
  price: number;
  options: { months: number; amount: number }[];
  until: string;
  active: boolean;
  trial: boolean;
  payments: SubscriptionPayment[];
}

export type AppointmentStatus = "booked" | "arrived" | "in_service" | "done" | "cancelled" | "no_show";

export interface BookingService {
  id: string;
  name: string;
  duration_min: number;
  price: number;
  is_active: boolean;
}

export interface Barber {
  id: string;
  full_name: string;
}

export interface Appointment {
  id: string;
  staff_id: string;
  staff_name: string;
  service_id: string;
  service_name: string;
  customer_name: string;
  customer_phone: string | null;
  starts_at: string;
  ends_at: string;
  status: AppointmentStatus;
  price: number;
  payment_method: "cash" | "card_transfer" | null;
}

export interface WorkingHour {
  weekday: number;
  start_time: string;
  end_time: string;
}

export interface Cashbox {
  day: string;
  collected_total: number;
  by_method: Record<string, number>;
  done_count: number;
  no_show_count: number;
  cancelled_count: number;
  expected_total: number;
  by_barber: { staff_id: string; staff_name: string; done_count: number; total: number }[];
}
