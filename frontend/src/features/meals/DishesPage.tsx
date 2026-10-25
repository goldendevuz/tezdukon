/**
 * §18.1 Taomlar kartotekasi — menyularda qayta ishlatiladi.
 * Allergenlar shu yerda kiritiladi; menyu e'lon qilinishidan oldin
 * bolalarning sog'liq profili bilan solishtiriladi.
 */

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { api } from "@/api/axios";
import { extractApiError } from "@/api/errors";
import { useAuthStore } from "@/store/authStore";
import type { Dish } from "./types";

const MENU_STAFF = ["OWNER", "SUPER_ADMIN", "BRANCH_ADMIN", "COOK"];

export default function DishesPage() {
  const { user } = useAuthStore();
  const qc = useQueryClient();
  const canEdit = !!user && MENU_STAFF.includes(user.role);

  const [search, setSearch] = useState("");
  const [form, setForm] = useState({ name: "", allergens: "", calories: "", ingredients: "" });

  const { data: dishes = [], isLoading } = useQuery<Dish[]>({
    queryKey: ["dishes-all", search],
    queryFn: () =>
      api.get(`/meals/dishes/?page_size=200&search=${encodeURIComponent(search)}`).then((r) => r.data.results ?? r.data),
  });

  const createDish = useMutation({
    mutationFn: () =>
      api.post("/meals/dishes/", {
        name: form.name.trim(),
        allergens: form.allergens.trim(),
        ingredients: form.ingredients.trim(),
        calories: form.calories ? Number(form.calories) : null,
      }),
    onSuccess: () => {
      toast.success("Taom qo'shildi");
      setForm({ name: "", allergens: "", calories: "", ingredients: "" });
      qc.invalidateQueries({ queryKey: ["dishes-all"] });
      qc.invalidateQueries({ queryKey: ["dishes"] });
    },
    onError: (e: any) => toast.error(extractApiError(e)),
  });

  return (
    <div className="p-4 md:p-6">
      <div className="mb-5">
        <h1 className="text-xl md:text-2xl font-bold text-gray-900">Taomlar kartotekasi</h1>
        <p className="text-gray-500 text-sm">Taom tarkibi, allergenlar va kaloriya</p>
      </div>

      {canEdit && (
        <div className="bg-white rounded-2xl border p-5 mb-5">
          <p className="font-semibold text-gray-900 mb-3">Yangi taom</p>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Taom nomi"
              className="ds-input"
            />
            <input
              value={form.allergens}
              onChange={(e) => setForm({ ...form, allergens: e.target.value })}
              placeholder="Allergenlar (vergul bilan)"
              className="ds-input"
            />
            <input
              type="number"
              min={0}
              value={form.calories}
              onChange={(e) => setForm({ ...form, calories: e.target.value })}
              placeholder="Kaloriya"
              className="ds-input"
            />
            <button
              onClick={() => createDish.mutate()}
              disabled={!form.name.trim() || createDish.isPending}
              className="btn-primary disabled:opacity-40"
            >
              {createDish.isPending ? "Saqlanmoqda..." : "Qo'shish"}
            </button>
          </div>
          <input
            value={form.ingredients}
            onChange={(e) => setForm({ ...form, ingredients: e.target.value })}
            placeholder="Tarkibi (ixtiyoriy)"
            className="ds-input mt-3 w-full"
          />
        </div>
      )}

      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Taom qidirish..."
        className="ds-input mb-4 max-w-sm"
      />

      {isLoading ? (
        <div className="h-40 bg-white rounded-2xl border animate-pulse" />
      ) : dishes.length === 0 ? (
        <div className="bg-white rounded-2xl border p-10 text-center text-gray-400">
          Taom topilmadi
        </div>
      ) : (
        <div className="bg-white rounded-2xl border overflow-x-auto">
          <table className="data-table w-full">
            <thead>
              <tr>
                <th className="text-left">Taom</th>
                <th className="text-left">Allergenlar</th>
                <th className="text-left">Kaloriya</th>
                <th className="text-left">Tarkibi</th>
              </tr>
            </thead>
            <tbody>
              {dishes.map((d) => (
                <tr key={d.id}>
                  <td className="font-medium text-gray-900">{d.name}</td>
                  <td>
                    {d.allergen_list.length === 0 ? (
                      <span className="text-gray-300">—</span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {d.allergen_list.map((a) => (
                          <span key={a} className="text-xs bg-amber-50 text-amber-700 px-2 py-0.5 rounded-full">
                            {a}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td>{d.calories ?? <span className="text-gray-300">—</span>}</td>
                  <td className="text-gray-500 text-sm max-w-xs truncate">
                    {d.ingredients || <span className="text-gray-300">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
