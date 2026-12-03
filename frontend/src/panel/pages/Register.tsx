import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import { ApiError } from "../../shared/api";
import { Button, Field, Input, Logo } from "../../shared/ui";
import { api, setTokens } from "../session";

const ERRORS = ["bad_slug", "slug_taken", "bad_phone", "phone_has_pending", "too_many_signups"];

/** Lotin harflari, raqam va chiziqcha: do'kon manzili `<slug>.tezdukon.uz`. */
const toSlug = (v: string) =>
  v.toLowerCase().replace(/[\u2018\u2019'`]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+/, "").slice(0, 32);

export function Register() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [form, setForm] = useState({ business_type: "shop" as "shop" | "barbershop", shop_name: "", slug: "", full_name: "", phone: "+998 ", password: "" });
  const [slugEdited, setSlugEdited] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({
      ...f,
      [key]: key === "slug" ? toSlug(e.target.value) : e.target.value,
      ...(key === "shop_name" && !slugEdited ? { slug: toSlug(e.target.value) } : {}),
    }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const tokens = await api.post<{ access_token: string; refresh_token: string }>("/api/auth/register", {
        ...form,
        slug: form.slug.replace(/-+$/, ""),
      });
      navigate("/", { replace: true });
      setTokens(tokens);
    } catch (err) {
      const code = err instanceof ApiError ? (err.status === 429 ? "too_many_signups" : err.code) : "";
      setError(t(ERRORS.includes(code) ? `signup.error.${code}` : "common.error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center px-5 py-10">
      <form onSubmit={submit} className="w-full max-w-sm space-y-5">
        <Logo />
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">
            <span className="marker">{t("signup.title")}</span>
          </h1>
          <p className="mt-1 text-sm text-zinc-500">{t("signup.subtitle")}</p>
        </div>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t("signup.type")}>
          {(["shop", "barbershop"] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={form.business_type === k}
              onClick={() => setForm((f) => ({ ...f, business_type: k }))}
              className={`rounded-2xl border-2 px-3 py-3 text-left text-sm font-bold ${
                form.business_type === k ? "border-ink-950 bg-brand-50 dark:bg-ink-800" : "border-ink-950/20"
              }`}
            >
              {t(`signup.type_${k}`)}
              <span className="mt-0.5 block text-xs font-medium text-zinc-500">{t(`signup.type_${k}_hint`)}</span>
            </button>
          ))}
        </div>
        <Field label={t("signup.shopName")}>
          <Input value={form.shop_name} onChange={set("shop_name")} required minLength={2} maxLength={100} />
        </Field>
        <Field label={t("signup.slug")} hint={`${form.slug || "dokon"}.tezdukon.uz`}>
          <Input
            value={form.slug}
            onChange={(e) => {
              setSlugEdited(true);
              set("slug")(e);
            }}
            required
            minLength={3}
            maxLength={32}
            autoCapitalize="none"
          />
        </Field>
        <Field label={t("signup.fullName")}>
          <Input value={form.full_name} onChange={set("full_name")} required minLength={2} autoComplete="name" />
        </Field>
        <Field label={t("login.phone")}>
          <Input type="tel" value={form.phone} onChange={set("phone")} required autoComplete="username" />
        </Field>
        <Field label={t("login.password")} hint={t("signup.passwordHint")}>
          <Input type="password" value={form.password} onChange={set("password")} required minLength={8} maxLength={72} autoComplete="new-password" />
        </Field>
        {error && (
          <p role="alert" className="rounded-2xl border-2 border-ink-950 bg-coral px-3 py-2 text-sm font-bold text-ink-950">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" loading={busy} className="w-full">
          {t("signup.submit")}
        </Button>
        <p className="text-center text-sm font-medium text-zinc-500">
          <a className="underline" href="/terms/" target="_blank" rel="noreferrer">
            {t("signup.terms")}
          </a>{" "}
          ·{" "}
          <Link className="underline" to="/">
            {t("signup.haveAccount")}
          </Link>
        </p>
      </form>
    </div>
  );
}
