/**
 * §18.1 — ota-ona bugungi menyuni ko'radi.
 * Backend faqat E'LON QILINGAN menyularni va faqat farzand filialini qaytaradi.
 */

import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/axios";
import type { DailyMenu } from "@/features/meals/types";
import { MEAL_ORDER, MEAL_TYPES } from "@/features/meals/types";

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function ParentMenuCard() {
  const day = todayISO();

  const { data, isLoading } = useQuery<{ results?: DailyMenu[] } | DailyMenu[]>({
    queryKey: ["parent-menu", day],
    queryFn: () => api.get(`/meals/menus/?menu_date=${day}`).then((r) => r.data),
    staleTime: 5 * 60 * 1000,
  });

  const menus: DailyMenu[] = Array.isArray(data) ? data : data?.results ?? [];
  const menu = menus[0];

  if (isLoading) return <div className="h-24 bg-white rounded-2xl border animate-pulse" />;
  if (!menu) return null;

  return (
    <div>
      <h2 className="text-base font-semibold text-gray-900 mb-3">Bugungi menyu</h2>
      <div className="bg-white rounded-2xl border p-5 space-y-3">
        {MEAL_ORDER.map((type) => {
          const items = menu.items.filter((i) => i.meal_type === type);
          if (items.length === 0) return null;
          return (
            <div key={type}>
              <p className="text-xs font-semibold text-gray-500 mb-1">
                {MEAL_TYPES[type].icon} {MEAL_TYPES[type].label}
              </p>
              {items.map((i) => (
                <div key={i.id} className="flex justify-between gap-3 text-sm py-0.5">
                  <span className="text-gray-900">{i.dish_name}</span>
                  {i.dish_allergens.length > 0 && (
                    <span className="text-xs text-amber-600 shrink-0">
                      {i.dish_allergens.join(", ")}
                    </span>
                  )}
                </div>
              ))}
            </div>
          );
        })}
        {menu.total_calories > 0 && (
          <p className="text-xs text-gray-400 pt-2 border-t border-gray-100">
            Jami: {menu.total_calories} kkal
          </p>
        )}
      </div>
    </div>
  );
}
