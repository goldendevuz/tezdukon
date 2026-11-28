import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ApiError } from "../../shared/api";
import { Button, Field, Input, Logo } from "../../shared/ui";
import { api, setTokens } from "../session";

export function Login() {
  const { t } = useTranslation();
  const [phone, setPhone] = useState("+998 ");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setTokens(await api.post("/api/auth/login", { phone, password }));
    } catch (err) {
      setError(err instanceof ApiError && err.status === 401 ? t("login.bad") : t("common.error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="relative m-4 hidden overflow-hidden rounded-[36px] border-2 border-ink-950 bg-brand-gradient p-12 text-white shadow-[6px_7px_0_var(--color-ink-950)] lg:flex lg:flex-col">
        <div className="absolute -top-32 -right-32 size-[420px] rounded-full bg-amber-300/30 blur-3xl" />
        <Logo className="relative [&>img]:rounded-[10px] [&>img]:ring-2 [&>img]:ring-white [&>span]:text-2xl" />
        <div className="relative mt-auto max-w-md space-y-6">
          <p className="text-4xl leading-tight font-extrabold">{t("login.slogan")}</p>
          <ul className="flex flex-wrap gap-3 text-sm font-bold text-ink-950">
            {(["orders", "stock", "deliveries"] as const).map((key, i) => (
              <li key={key} className={`rounded-2xl border-2 border-ink-950 px-4 py-2 shadow-[3px_4px_0_var(--color-ink-950)] ${["bg-amber-300", "bg-emerald-300", "bg-white"][i]}`}>
                {["🛍️", "📦", "🛵"][i]} {key === "deliveries" ? t("shop.delivery") : t(`nav.${key}`)}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="flex items-center justify-center px-5 py-12">
        <form onSubmit={submit} className="w-full max-w-sm space-y-6">
          <Logo className="lg:hidden" />
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight">
              <span className="marker">{t("login.title")}</span>
            </h1>
            <p className="mt-1 text-sm text-zinc-500">{t("login.subtitle")}</p>
          </div>
          <div className="space-y-4">
            <Field label={t("login.phone")}>
              <Input
                type="tel"
                autoComplete="username"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
            </Field>
            <Field label={t("login.password")}>
              <Input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </Field>
          </div>
          {error && (
            <p role="alert" className="rounded-2xl border-2 border-ink-950 bg-coral px-3 py-2 text-sm font-bold text-ink-950">
              {error}
            </p>
          )}
          <Button type="submit" size="lg" loading={busy} className="w-full">
            {t("login.submit")}
          </Button>
          <p className="text-center text-sm font-bold">
            <Link className="underline" to="/register">
              {t("signup.link")}
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
