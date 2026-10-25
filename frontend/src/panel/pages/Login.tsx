import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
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
      <div className="relative hidden overflow-hidden bg-ink-950 p-12 text-white lg:flex lg:flex-col">
        <div className="absolute -top-40 -right-40 size-[520px] rounded-full bg-brand-500/30 blur-3xl" />
        <div className="absolute -bottom-48 -left-24 size-[420px] rounded-full bg-ocean-500/20 blur-3xl" />
        <Logo className="relative [&>span]:text-2xl" />
        <div className="relative mt-auto max-w-md">
          <p className="text-4xl leading-tight font-bold">Telegramda do‘kon, menyu va bron.</p>
          <p className="mt-2 text-4xl font-bold text-brand-300">5 daqiqada.</p>
        </div>
      </div>

      <div className="flex items-center justify-center px-5 py-12">
        <form onSubmit={submit} className="w-full max-w-sm space-y-6">
          <Logo className="lg:hidden" />
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{t("login.title")}</h1>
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
            <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-900/30 dark:text-red-300">
              {error}
            </p>
          )}
          <Button type="submit" size="lg" loading={busy} className="w-full">
            {t("login.submit")}
          </Button>
        </form>
      </div>
    </div>
  );
}
