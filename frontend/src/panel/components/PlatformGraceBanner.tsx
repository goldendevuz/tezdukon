import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { useMe } from "../App";
import { Notice } from "./kit";

/** Tezdukon kassasi muddati: o'z kassasi ulanmagan do'kon egasiga ogohlantirish. */
export function PlatformGraceBanner() {
  const { t } = useTranslation();
  const { tenant, user } = useMe();
  if (!user.roles.includes("owner") || tenant.own_inpay || !tenant.platform_payments || !tenant.platform_until) {
    return null;
  }
  const until = new Date(tenant.platform_until);
  const days = Math.max(0, Math.ceil((until.getTime() - Date.now()) / 86_400_000));
  return (
    <div className="mb-4">
      <Notice tone={days > 3 ? "warn" : "error"}>
        {t(days ? "settings.graceLeft" : "settings.graceOver", {
          n: days,
          date: new Intl.DateTimeFormat("ru-RU").format(until),
        })}{" "}
        <Link className="underline" to="/settings">
          {t("settings.graceConnect")}
        </Link>
      </Notice>
    </div>
  );
}
