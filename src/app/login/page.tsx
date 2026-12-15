"use client";

import Link from "next/link";
import { Suspense, useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { useLang } from "@/lib/lang";
import { BrandMark, Button, Field, Note, PasswordField, fieldClass } from "@/components/ui";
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
    <div className="flex flex-1 flex-col gap-6 py-4">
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
        </form>

        <div className="space-y-3 text-center">
          <Link
            href="/signup"
            className="block rounded-2xl border border-line bg-raised px-4 py-3.5 text-[15px] font-semibold text-ink"
          >
            {t("createMafiaGroup")}
          </Link>
          <p className="text-[15px]">
            <Link href="/forgot" className="text-muted underline-offset-2 hover:text-accent hover:underline">
              {t("forgotPassword")}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
