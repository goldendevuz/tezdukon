import type { DashData, Period } from "./shared";
import { fmtM } from "./shared";

export type KpiKey = "income" | "expense" | "profit" | "students" | "groups" | "debt" | "attendance";

export interface ExecConfig {
  order: KpiKey[];           // ko'rinadigan KPI'lar tartibi
  sections: { chart: boolean; attention: boolean; quick: boolean };
}

export const ALL_KPIS: KpiKey[] = ["income", "expense", "profit", "students", "groups", "debt", "attendance"];

export const DEFAULT_EXEC: ExecConfig = {
  order: ["income", "profit", "students", "debt", "attendance"],
  sections: { chart: true, attention: true, quick: true },
};

export interface KpiCell { key: KpiKey; label: string; value: string; unit: string; tone: "good" | "bad" | "warn" | "neutral"; link: string }

export function computeKpi(key: KpiKey, dash: DashData | undefined, period: Period): KpiCell {
  const fin = dash?.financial; const ov = dash?.overview; const debt = dash?.debt; const att = dash?.attendance;
  switch (key) {
    case "income": {
      const v = period === "today" ? fin?.today_income ?? 0 : fin?.monthly_income ?? 0;
      return { key, label: period === "today" ? "Bugungi tushum" : "Oylik tushum", value: fmtM(v), unit: "so'm", tone: "neutral", link: "/payments" };
    }
    case "expense": return { key, label: "Oylik xarajat", value: fmtM(fin?.monthly_expense ?? 0), unit: "so'm", tone: "warn", link: "/expenses" };
    case "profit": return { key, label: "Sof foyda", value: fmtM(fin?.monthly_net_profit ?? 0), unit: "so'm", tone: (fin?.monthly_net_profit ?? 0) >= 0 ? "good" : "bad", link: "/reports" };
    case "students": return { key, label: "Aktiv bolalar", value: `${ov?.students?.active ?? 0}`, unit: `/ ${ov?.students?.total ?? 0}`, tone: "neutral", link: "/students" };
    case "groups": return { key, label: "Faol guruhlar", value: `${ov?.groups?.active ?? 0}`, unit: "", tone: "neutral", link: "/groups" };
    case "debt": return { key, label: "Qarzdorlik", value: fmtM(debt?.total_debt ?? 0), unit: `so'm · ${debt?.debtor_count ?? 0} ta`, tone: (debt?.total_debt ?? 0) > 0 ? "warn" : "good", link: "/debtors" };
    case "attendance": return { key, label: "Bugungi davomat", value: `${att?.today_rate ?? 0}%`, unit: `${att?.today_present ?? 0}/${att?.today_total ?? 0}`, tone: (att?.today_rate ?? 0) >= 80 ? "good" : "warn", link: "/attendance" };
  }
}
