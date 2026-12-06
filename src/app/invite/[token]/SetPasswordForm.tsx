"use client";

import { useState } from "react";
import { useLang } from "@/lib/lang";
import { BrandMark, Button, Field, Note, PasswordField } from "@/components/ui";
import { AuthLangSwitch } from "@/components/AuthLangSwitch";
import { setPasswordWithTokenAction } from "@/server/actions/users";

export function SetPasswordForm({ kind, token }: { kind: "invite" | "reset"; token: string }) {
  const { t } = useLang();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  return (
    <div className="flex flex-1 flex-col gap-6 py-4">
      <AuthLangSwitch />
      <div className="flex flex-1 flex-col justify-center gap-8">
        <div className="text-center">
          <BrandMark className="mx-auto mb-5 h-16 w-16" />
          <h1 className="text-3xl font-bold">{kind === "reset" ? t("forgotPasswordTitle") : t("setPassword")}</h1>
          {kind === "invite" ? <p className="mt-2 text-[15px] text-muted">{t("inviteWelcome")}</p> : null}
        </div>
        {done ? (
          <div className="space-y-4">
            <Note tone="ok">{t("passwordSaved")}</Note>
            <Button href="/login" size="lg">
              {t("login")}
            </Button>
          </div>
        ) : (
          <form
            className="space-y-4"
            action={async (formData) => {
              const result = await setPasswordWithTokenAction(kind, token, formData);
              if (result?.ok) setDone(true);
              else if (result?.error === "short") setError(t("passwordTooShort"));
              else if (result?.error === "mismatch") setError(t("passwordMismatch"));
              else if (result?.error === "disabled") setError(t("accountDisabled"));
              else setError(t("inviteExpired"));
            }}
          >
            <Field label={t("newPassword")}>
              <PasswordField name="password" minLength={8} required autoComplete="new-password" />
            </Field>
            <Field label={t("confirmPassword")}>
              <PasswordField name="confirm" minLength={8} required autoComplete="new-password" />
            </Field>
            {error ? <Note tone="danger">{error}</Note> : null}
            <Button type="submit" size="lg">
              {t("save")}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
