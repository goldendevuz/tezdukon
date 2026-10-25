/**
 * §4.6 Filial switcher — faqat bir nechta filialni ko'ra oladigan rollar uchun.
 * Tanlangan filial global store'ga yoziladi va ro'yxat sahifalarida default filtr bo'ladi.
 */

import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/axios";
import { useAuthStore } from "@/store/authStore";
import { useBranchStore } from "@/store/branchStore";
import SearchableSelect from "@/components/ui/SearchableSelect";

interface Branch { id: number; name: string }

const MULTI_BRANCH_ROLES = ["OWNER", "SUPER_ADMIN"];

export default function BranchSwitcher() {
  const { user } = useAuthStore();
  const { activeBranch, setActiveBranch } = useBranchStore();

  const canSwitch = !!user && MULTI_BRANCH_ROLES.includes(user.role);

  const { data: branches = [] } = useQuery<Branch[]>({
    queryKey: ["branches-list"],
    queryFn: () => api.get("/branches/?page_size=100").then((r) => r.data.results ?? r.data),
    enabled: canSwitch,
    staleTime: 5 * 60 * 1000,
  });

  if (!canSwitch || branches.length < 2) return null;

  return (
    <div className="hidden md:block w-44">
      <SearchableSelect
        value={activeBranch}
        onChange={setActiveBranch}
        emptyLabel="Barcha filiallar"
        placeholder="Barcha filiallar"
        options={branches.map((b) => ({ value: String(b.id), label: b.name }))}
      />
    </div>
  );
}
