/**
 * §4.6 Filial switcher — global faol filial.
 * Ro'yxat sahifalari (Bolalar, Guruhlar) shu filialdan default filtr oladi.
 * "" = barcha filiallar.
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";

interface BranchState {
  activeBranch: string; // branch id yoki ""
  setActiveBranch: (id: string) => void;
}

export const useBranchStore = create<BranchState>()(
  persist(
    (set) => ({
      activeBranch: "",
      setActiveBranch: (id) => set({ activeBranch: id }),
    }),
    { name: "bogcha-active-branch" }
  )
);
