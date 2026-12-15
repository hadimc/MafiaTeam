"use client";

import { useActionState } from "react";
import { useLang } from "@/lib/lang";
import { Button, Field, Note, fieldClass } from "@/components/ui";
import { CaptchaField } from "@/components/CaptchaField";
import { createGroupAction } from "@/server/actions/groups";

export function CreateGroupForm({ siteKey, bypass }: { siteKey: string; bypass: boolean }) {
  const { t } = useLang();
  const [state, action, pending] = useActionState(createGroupAction, null);

  return (
    <form action={action} className="space-y-4">
      <fieldset className="space-y-3">
        <legend className="mb-1 block text-sm font-medium text-muted">{t("name")}</legend>
        <Field label={t("langFarsi")}>
          <input name="name" className={fieldClass} required />
        </Field>
        <Field label={t("langEnglish")}>
          <input name="nameEn" dir="ltr" className={fieldClass} />
        </Field>
      </fieldset>
      <CaptchaField siteKey={siteKey} bypass={bypass} />
      {state?.error === "verify" ? <Note tone="danger">{t("verifyEmailFirst")}</Note> : null}
      {state?.error === "captcha" ? <Note tone="danger">{t("captchaFailed")}</Note> : null}
      {state?.error === "rate" ? <Note tone="danger">{t("rateLimited")}</Note> : null}
      {state?.error === "missing" ? <Note tone="danger">{t("signupMissing")}</Note> : null}
      <Button type="submit" size="lg" disabled={pending}>
        {t("createGroup")}
      </Button>
    </form>
  );
}
