"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useLang } from "@/lib/lang";
import { BrandMark, Button, Field, Note, fieldClass } from "@/components/ui";
import { AuthLangSwitch } from "@/components/AuthLangSwitch";
import { requestPasswordResetAction } from "@/server/actions/auth";

export default function ForgotPasswordPage() {
  const { t } = useLang();
  const [state, action, pending] = useActionState(requestPasswordResetAction, null);

  return (
    <div className="flex flex-1 flex-col gap-6 py-4">
      <AuthLangSwitch />
      <div className="flex flex-1 flex-col justify-center gap-8">
        <div className="text-center">
          <BrandMark className="mx-auto mb-5 h-16 w-16" />
          <h1 className="text-3xl font-bold text-ink">{t("forgotPasswordTitle")}</h1>
          <p className="mt-2 text-[15px] leading-7 text-muted">{t("forgotPasswordHint")}</p>
        </div>

        {state?.sent ? (
          <div className="space-y-4">
            <Note tone="ok" title={t("forgotPasswordSent")}>
              {t("forgotPasswordExpiry")}
            </Note>
            <Button href="/login" variant="secondary" size="lg">
              {t("backToLogin")}
            </Button>
          </div>
        ) : (
          <form action={action} className="space-y-4">
            <Field label={t("emailOrUsername")}>
              <input id="username" name="username" dir="ltr" autoComplete="username" className={fieldClass} />
            </Field>
            {state?.error === "rate" ? (
              <Note tone="danger">{t("resetTooSoon")}</Note>
            ) : state?.error ? (
              <Note tone="danger">{t("checkFields")}</Note>
            ) : null}
            <Button type="submit" size="lg" disabled={pending}>
              {t("sendResetEmail")}
            </Button>
            <p className="text-center text-[15px]">
              <Link href="/login" className="font-semibold text-accent">
                {t("backToLogin")}
              </Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
