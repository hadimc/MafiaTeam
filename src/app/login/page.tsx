"use client";

import Link from "next/link";
import { Suspense, useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { useLang } from "@/lib/lang";
import { BrandMark, Button, Field, Icon, Note, PasswordField, fieldClass } from "@/components/ui";
import { loginAction } from "@/server/actions/auth";

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const { t } = useLang();
  const [state, action, pending] = useActionState(loginAction, null);
  const next = useSearchParams().get("next") ?? "";

  return (
    <div className="flex flex-1 flex-col py-4">
      <div className="flex flex-1 flex-col justify-center gap-8">
        <div className="text-center">
          <BrandMark className="mx-auto mb-5 h-16 w-16" />
          <h1 className="text-3xl font-bold text-ink">{t("appName")}</h1>
          <p className="mt-2 text-[15px] text-muted">{t("tagline")}</p>
        </div>

        <form action={action} className="space-y-4">
          {next ? <input type="hidden" name="next" value={next} /> : null}
          <Field label={t("emailOrUsername")}>
            <input id="username" name="username" dir="ltr" autoComplete="username" className={fieldClass} />
          </Field>
          <Field label={t("password")}>
            <PasswordField name="password" autoComplete="current-password" />
          </Field>
          {state?.error === "disabled" ? (
            <Note tone="danger">{t("accountDisabled")}</Note>
          ) : state?.error === "rate" ? (
            <Note tone="danger">{t("rateLimited")}</Note>
          ) : state?.error ? (
            <Note tone="danger">{t("invalidLogin")}</Note>
          ) : null}
          <Button type="submit" size="lg" disabled={pending}>
            {t("login")}
          </Button>
          <p className="text-center text-[15px]">
            <Link href="/forgot" className="text-muted underline-offset-2 hover:text-accent hover:underline">
              {t("forgotPassword")}
            </Link>
          </p>
        </form>
      </div>

      <p className="mt-10 border-t border-line pt-5 text-center text-[13px] text-muted">
        <Link href="/signup" className="underline-offset-2 hover:text-ink hover:underline">
          {t("createMafiaGroupAdminLink")}
        </Link>
      </p>
      <LegalDocs />
    </div>
  );
}

function LegalDocs() {
  const { t } = useLang();
  const items = [
    ["/privacy", t("privacyPolicy")],
    ["/terms", t("termsOfService")],
    ["/support", t("support")],
    ["/delete-account", t("deleteAccount")],
  ] as const;

  return (
    <details className="mt-1 flex flex-col items-center">
      <summary className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-full text-muted transition hover:bg-raised hover:text-ink [&::-webkit-details-marker]:hidden">
        <Icon name="doc" className="h-5 w-5" />
        <span className="sr-only">{t("documents")}</span>
      </summary>
      <nav className="flex flex-col items-center gap-1 pb-1 text-[13px] text-muted">
        {items.map(([href, label]) => (
          <Link key={href} href={href} className="underline-offset-2 hover:text-ink hover:underline">
            {label}
          </Link>
        ))}
      </nav>
    </details>
  );
}
