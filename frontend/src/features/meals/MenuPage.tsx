/**
 * §18.1 Ovqatlanish — kunlik menyu.
 * Oshxona/admin: qoralama tuzadi, allergiya ogohlantiruvini ko'radi, e'lon qiladi.
 * E'lon qilingandan keyin menyu qulflanadi va ota-onalarga xabar ketadi.
 */

import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { api } from "@/api/axios";
import { extractApiError } from "@/api/errors";
import { useAuthStore } from "@/store/authStore";
import { useBranchStore } from "@/store/branchStore";
import SearchableSelect from "@/components/ui/SearchableSelect";
import type { AllergyWarning, DailyMenu, Dish, MealType } from "./types";
import { MEAL_ORDER, MEAL_TYPES } from "./types";

const MENU_STAFF = ["OWNER", "SUPER_ADMIN", "BRANCH_ADMIN", "COOK"];

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

interface Branch { id: number; name: string }

export default function MenuPage() {
  const { user } = useAuthStore();
  const { activeBranch } = useBranchStore();
  const qc = useQueryClient();
  const canEdit = !!user && MENU_STAFF.includes(user.role);

  const [day, setDay] = useState(todayISO());
  const [branchId, setBranchId] = useState(activeBranch);

  const { data: branches = [] } = useQuery<Branch[]>({
    queryKey: ["menu-branches"],
    queryFn: () => api.get("/branches/?page_size=100").then((r) => r.data.results ?? r.data),
  });

  useEffect(() => {
    if (!branchId && branches.length > 0) setBranchId(String(branches[0].id));
  }, [branches, branchId]);
  // Navbardagi filial almashsa — sinxronlash
  useEffect(() => { if (activeBranch) setBranchId(activeBranch); }, [activeBranch]);

  const { data: menus, isLoading } = useQuery<{ results?: DailyMenu[] } | DailyMenu[]>({
    queryKey: ["menus", branchId, day],
    queryFn: () => api.get(`/meals/menus/?branch=${branchId}&menu_date=${day}`).then((r) => r.data),
    enabled: !!branchId,
  });

  const list: DailyMenu[] = Array.isArray(menus) ? menus : menus?.results ?? [];
  const menu = list[0] ?? null;

  const createMenu = useMutation({
    mutationFn: () => api.post("/meals/menus/", { branch: Number(branchId), menu_date: day }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["menus"] }),
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  return (
    <div className="p-4 md:p-6">
      <div className="mb-5">
        <h1 className="text-xl md:text-2xl font-bold text-gray-900">Ovqatlanish menyusi</h1>
        <p className="text-gray-500 text-sm">Kunlik menyu, porsiyalar va allergiya nazorati</p>
      </div>

      {/* Filtrlar */}
      <div className="flex flex-wrap gap-3 mb-5">
        <div className="min-w-[200px]">
          <SearchableSelect
            value={branchId}
            onChange={setBranchId}
            options={branches.map((b) => ({ value: String(b.id), label: b.name }))}
            placeholder="Filial"
          />
        </div>
        <input
          type="date"
          value={day}
          onChange={(e) => setDay(e.target.value)}
          className="ds-input max-w-[180px]"
        />
      </div>

      {isLoading ? (
        <div className="h-40 bg-white rounded-2xl border animate-pulse" />
      ) : !menu ? (
        <div className="bg-white rounded-2xl border p-10 text-center">
          <p className="text-3xl mb-2">🍽</p>
          <p className="text-gray-500 mb-4">Bu kun uchun menyu tuzilmagan</p>
          {canEdit && (
            <button
              onClick={() => createMenu.mutate()}
              disabled={createMenu.isPending || !branchId}
              className="btn-primary"
            >
              {createMenu.isPending ? "Yaratilmoqda..." : "Menyu yaratish"}
            </button>
          )}
        </div>
      ) : (
        <MenuCard menu={menu} canEdit={canEdit} />
      )}
    </div>
  );
}

function MenuCard({ menu, canEdit }: { menu: DailyMenu; canEdit: boolean }) {
  const qc = useQueryClient();
  const published = menu.status === "PUBLISHED";
  const editable = canEdit && !published;

  const { data: warnings } = useQuery<{ count: number; warnings: AllergyWarning[] }>({
    queryKey: ["menu-warnings", menu.id, menu.items.length],
    queryFn: () => api.get(`/meals/menus/${menu.id}/allergy-warnings/`).then((r) => r.data),
    enabled: canEdit,
  });

  const publishMutation = useMutation({
    mutationFn: () => api.post(`/meals/menus/${menu.id}/publish/`),
    onSuccess: () => {
      toast.success("Menyu e'lon qilindi, ota-onalarga xabar yuborildi");
      qc.invalidateQueries({ queryKey: ["menus"] });
    },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  const removeItem = useMutation({
    mutationFn: (id: number) => api.delete(`/meals/menu-items/${id}/`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["menus"] }),
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  return (
    <div className="space-y-4">
      {/* Sarlavha */}
      <div className="bg-white rounded-2xl border p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-bold text-gray-900">{menu.branch_name}</h2>
          <p className="text-sm text-gray-500">
            {menu.items.length} taom · {menu.total_calories} kkal
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span
            className={`text-xs px-2.5 py-1 rounded-full font-medium ${
              published ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-600"
            }`}
          >
            {menu.status_display}
          </span>
          {editable && (
            <button
              onClick={() => publishMutation.mutate()}
              disabled={publishMutation.isPending || menu.items.length === 0}
              className="btn-primary disabled:opacity-40"
            >
              {publishMutation.isPending ? "Yuborilmoqda..." : "E'lon qilish"}
            </button>
          )}
        </div>
      </div>

      {/* Allergiya ogohlantiruvi */}
      {canEdit && warnings && warnings.count > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4">
          <p className="font-semibold text-amber-900 text-sm mb-2">
            ⚠️ {warnings.count} ta allergiya to'qnashuvi
          </p>
          <div className="space-y-1">
            {warnings.warnings.map((w, i) => (
              <p key={i} className="text-sm text-amber-800">
                <span className="font-medium">{w.student_name}</span>
                {w.group && <span className="text-amber-600"> ({w.group})</span>} — {w.dish} /{" "}
                {w.meal_type} → <span className="font-medium">{w.allergens.join(", ")}</span>
              </p>
            ))}
          </div>
        </div>
      )}

      {/* Ovqat turlari */}
      {MEAL_ORDER.map((type) => {
        const items = menu.items.filter((i) => i.meal_type === type);
        if (!editable && items.length === 0) return null;

        return (
          <div key={type} className="bg-white rounded-2xl border p-5">
            <p className="font-semibold text-gray-900 mb-3">
              {MEAL_TYPES[type].icon} {MEAL_TYPES[type].label}
            </p>

            {items.length === 0 ? (
              <p className="text-sm text-gray-400 mb-3">Taom qo'shilmagan</p>
            ) : (
              <div className="space-y-2 mb-3">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 py-2 border-b border-gray-50 last:border-0"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900">{item.dish_name}</p>
                      <p className="text-xs text-gray-400">
                        {item.portion_count} porsiya
                        {item.dish_calories ? ` · ${item.dish_calories} kkal` : ""}
                        {item.dish_allergens.length > 0 && (
                          <span className="text-amber-600"> · {item.dish_allergens.join(", ")}</span>
                        )}
                      </p>
                    </div>
                    {editable && (
                      <button
                        onClick={() => removeItem.mutate(item.id)}
                        className="text-xs text-red-500 hover:text-red-700 shrink-0"
                      >
                        O'chirish
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {editable && <AddItemRow menuId={menu.id} mealType={type} />}
          </div>
        );
      })}
    </div>
  );
}

function AddItemRow({ menuId, mealType }: { menuId: number; mealType: MealType }) {
  const qc = useQueryClient();
  const [dishId, setDishId] = useState("");
  const [portions, setPortions] = useState("");

  const { data: dishes = [] } = useQuery<Dish[]>({
    queryKey: ["dishes"],
    queryFn: () => api.get("/meals/dishes/?is_active=true&page_size=200").then((r) => r.data.results ?? r.data),
  });

  const addItem = useMutation({
    mutationFn: () =>
      api.post("/meals/menu-items/", {
        menu: menuId,
        meal_type: mealType,
        dish: Number(dishId),
        portion_count: Number(portions) || 0,
      }),
    onSuccess: () => {
      setDishId("");
      setPortions("");
      qc.invalidateQueries({ queryKey: ["menus"] });
      qc.invalidateQueries({ queryKey: ["menu-warnings"] });
    },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  return (
    <div className="flex flex-wrap gap-2">
      <div className="flex-1 min-w-[180px]">
        <SearchableSelect
          value={dishId}
          onChange={setDishId}
          options={dishes.map((d) => ({
            value: String(d.id),
            label: d.name,
            sub: d.allergen_list.length ? `Allergen: ${d.allergen_list.join(", ")}` : undefined,
          }))}
          placeholder="Taom tanlang"
        />
      </div>
      <input
        type="number"
        min={0}
        value={portions}
        onChange={(e) => setPortions(e.target.value)}
        placeholder="Porsiya"
        className="ds-input w-28"
      />
      <button
        onClick={() => addItem.mutate()}
        disabled={!dishId || addItem.isPending}
        className="btn-secondary disabled:opacity-40"
      >
        Qo'shish
      </button>
    </div>
  );
}
