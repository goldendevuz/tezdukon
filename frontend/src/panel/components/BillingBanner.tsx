import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router";
import type { Billing } from "../../shared/types";
import { api } from "../session";
import { Notice } from "./kit";

/** Obuna muddati tugagan bo'lsa ogohlantiradi; do'kon ishlashda davom etadi. */
export function BillingBanner() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const billing = useQuery({
    queryKey: ["billing"],
    queryFn: () => api.get<Billing>("/api/billing"),
    staleTime: 5 * 60_000,
  });
  if (!billing.data?.enabled || billing.data.active || pathname === "/billing") return null;
  return (
    <div className="mb-4">
      <Notice tone="warn">
        {t("billing.banner")}{" "}
        <Link to="/billing" className="underline">
          {t("billing.pay")}
        </Link>
      </Notice>
    </div>
  );
}
