export const MEAL_TYPES = {
  BREAKFAST: { label: "Nonushta", icon: "🥣" },
  SECOND_BREAKFAST: { label: "Ikkinchi nonushta", icon: "🍎" },
  LUNCH: { label: "Tushlik", icon: "🍲" },
  SNACK: { label: "Kechki salqin", icon: "🍪" },
} as const;

export type MealType = keyof typeof MEAL_TYPES;

export const MEAL_ORDER: MealType[] = ["BREAKFAST", "SECOND_BREAKFAST", "LUNCH", "SNACK"];

export interface Dish {
  id: number;
  name: string;
  description: string;
  ingredients: string;
  allergens: string;
  allergen_list: string[];
  calories: number | null;
  is_active: boolean;
}

export interface MenuItem {
  id: number;
  menu: number;
  meal_type: MealType;
  meal_type_display: string;
  dish: number;
  dish_name: string;
  dish_allergens: string[];
  dish_calories: number | null;
  portion_count: number;
  serve_time: string | null;
}

export interface DailyMenu {
  id: number;
  branch: number;
  branch_name: string;
  menu_date: string;
  note: string;
  status: "DRAFT" | "PUBLISHED";
  status_display: string;
  published_at: string | null;
  items: MenuItem[];
  total_calories: number;
}

export interface AllergyWarning {
  student_id: number;
  student_name: string;
  group: string | null;
  dish: string;
  meal_type: string;
  allergens: string[];
}
