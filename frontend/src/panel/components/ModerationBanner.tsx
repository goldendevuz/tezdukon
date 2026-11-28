import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { Tenant } from "../../shared/types";
import { Button } from "../../shared/ui";
import { useMe } from "../App";
import { api } from "../session";
import { Notice } from "./kit";

export function ModerationBanner() {
  const { t } = useTranslation();
  const { tenant, user } = useMe();
  const qc = useQueryClient();
  const resubmit = useMutation({
    mutationFn: () => api.post<Tenant>("/api/tenant/resubmit"),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["me"] }),
  });
  if (tenant.moderation === "approved") return null;
  const rejected = tenant.moderation === "rejected";
  return (
    <div className="mb-4 space-y-2">
      <Notice tone={rejected ? "error" : "warn"}>
        {t(rejected ? "signup.rejected" : "signup.pending")}{" "}
        {rejected ? tenant.moderation_note : (
          <a className="underline" href={tenant.web_url} target="_blank" rel="noreferrer">
            {tenant.web_url}
          </a>
        )}
      </Notice>
      {rejected && user.roles.includes("owner") && (
        <Button type="button" disabled={resubmit.isPending} onClick={() => resubmit.mutate()}>
          {t("signup.resubmit")}
        </Button>
      )}
    </div>
  );
}
