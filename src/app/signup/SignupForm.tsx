"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useLang } from "@/lib/lang";
import { BrandMark, Button, Field, Note, PasswordField, fieldClass } from "@/components/ui";
import { CaptchaField } from "@/components/CaptchaField";
import { signupAction } from "@/server/actions/auth";

export function SignupForm({ siteKey, bypass }: { siteKey: string; bypass: boolean }) {
  const { t } = useLang();
  const [state, action, pending] = useActionState(signupAction, null);
  const [confirmedAdmin, setConfirmedAdmin] = useState(false);

  if (state?.sent) {
    return (
      <div className="flex flex-1 flex-col justify-center gap-4 py-8 text-center">
        <BrandMark className="mx-auto h-16 w-16" />
        <h1 className="text-2xl font-bold text-ink">{t("verifyEmailSentTitle")}</h1>
        <p className="text-[15px] text-muted">{t("verifyEmailSentBody")}</p>
        <Link href="/dashboard" className="font-semibold text-accent">
          {t("continue")}
        </Link>
      </div>
    );
  }

  if (!confirmedAdmin) {
    return (
      <div className="flex flex-1 flex-col justify-center gap-6 py-8">
        <div className="text-center">
          <BrandMark className="mx-auto mb-5 h-16 w-16" />
          <h1 className="text-2xl font-bold text-ink">{t("signupGateTitle")}</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted">{t("signupGateBody")}</p>
        </div>
        <div className="space-y-3">
          <Button type="button" size="lg" onClick={() => setConfirmedAdmin(true)}>
            {t("signupGateContinue")}
          </Button>
          <p className="text-center text-[15px]">
            <Link href="/login" className="font-semibold text-accent">
              {t("login")}
            </Link>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-6 py-4">
      <div className="text-center">
        <BrandMark className="mx-auto mb-5 h-16 w-16" />
        <h1 className="text-3xl font-bold text-ink">{t("createMafiaGroup")}</h1>
        <p className="mt-2 text-[15px] text-muted">{t("signupHint")}</p>
      </div>
      <form action={action} className="space-y-4">
        <Field label={t("username")}>
          <input name="username" dir="ltr" autoComplete="username" className={fieldClass} required />
        </Field>
        <Field label={t("email")}>
          <input name="email" type="email" dir="ltr" autoComplete="email" className={fieldClass} required />
        </Field>
        <Field label={t("displayName")}>
          <input name="displayName" className={fieldClass} required />
        </Field>
        <Field label={t("displayNameEn")}>
          <input name="displayNameEn" dir="ltr" className={fieldClass} />
        </Field>
        <Field label={t("password")}>
          <PasswordField name="password" autoComplete="new-password" />
        </Field>
        <CaptchaField siteKey={siteKey} bypass={bypass} />
        {state?.error === "taken" ? <Note tone="danger">{t("signupTaken")}</Note> : null}
        {state?.error === "captcha" ? <Note tone="danger">{t("captchaFailed")}</Note> : null}
        {state?.error === "rate" ? <Note tone="danger">{t("rateLimited")}</Note> : null}
        {state?.error === "missing" ? <Note tone="danger">{t("signupMissing")}</Note> : null}
        <Button type="submit" size="lg" disabled={pending}>
          {t("createMafiaGroup")}
        </Button>
        <p className="text-center text-[15px]">
          <Link href="/login" className="font-semibold text-accent">
            {t("login")}
          </Link>
        </p>
      </form>
    </div>
  );
}
