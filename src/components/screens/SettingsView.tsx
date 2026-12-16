"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLang } from "@/lib/lang";
import { Button, Field, ListGroup, ListRow, Note, PasswordField, SeatAvatar, Sheet, fieldClass } from "@/components/ui";
import { clearStoredRefreshToken } from "@/lib/mafiaShell";
import { logoutAction } from "@/server/actions/auth";
import { updateMyEmailAction, updateMyPasswordAction, updateMyProfileAction } from "@/server/actions/users";

type Profile = {
  username: string;
  email: string;
  displayName: string;
  displayNameEn: string;
};

export function SettingsView({ profile }: { profile: Profile }) {
  const { t, name } = useLang();
  const router = useRouter();
  const [sheet, setSheet] = useState<null | "name" | "email" | "password">(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  function open(next: "name" | "email" | "password") {
    setError(null);
    setSheet(next);
  }

  function done(message: string) {
    setSheet(null);
    setSaved(message);
    router.refresh();
    window.setTimeout(() => setSaved(null), 2500);
  }

  return (
    <div className="flex flex-1 flex-col gap-5">
      <header className="flex items-center gap-4 pt-4">
        <SeatAvatar name={name(profile)} />
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold">{name(profile)}</h1>
          <p dir="ltr" className="text-start text-sm text-muted">
            @{profile.username}
          </p>
        </div>
      </header>

      {saved ? <Note tone="ok">{saved}</Note> : null}

      <ListGroup>
        <ListRow icon="chat" label={t("assistant")} hint={t("assistantSub")} href="/assistant" />
        <ListRow icon="book" label={t("houseRules")} href="/rules" />
        <ListRow icon="history" label={t("pastEvents")} href="/past" />
      </ListGroup>

      <ListGroup>
        <ListRow icon="user" label={t("changeName")} hint={name(profile)} onClick={() => open("name")} />
        <ListRow icon="globe" label={t("changeEmail")} hint={profile.email} onClick={() => open("email")} />
        <ListRow icon="shield" label={t("changePassword")} onClick={() => open("password")} />
      </ListGroup>

      <Button
        type="button"
        variant="secondary"
        onClick={() => {
          void (async () => {
            try {
              await clearStoredRefreshToken();
            } catch {
              // Still end the server session if the phone store is unavailable.
            }
            await logoutAction();
          })();
        }}
      >
        {t("logout")}
      </Button>

      <Sheet open={sheet === "name"} onClose={() => setSheet(null)} title={t("changeName")}>
        <form
          className="space-y-3 pb-4"
          action={async (formData) => {
            const result = await updateMyProfileAction(formData);
            if (result?.error) setError(t("checkFields"));
            else done(t("saved"));
          }}
        >
          <Field label={t("nameFa")}>
            <input name="displayName" defaultValue={profile.displayName} required dir="rtl" className={fieldClass} />
          </Field>
          <Field label={t("nameEn")}>
            <input name="displayNameEn" defaultValue={profile.displayNameEn} dir="ltr" className={fieldClass} />
          </Field>
          {error ? <Note tone="danger">{error}</Note> : null}
          <Button type="submit" size="lg">
            {t("save")}
          </Button>
        </form>
      </Sheet>

      <Sheet open={sheet === "email"} onClose={() => setSheet(null)} title={t("changeEmail")}>
        <form
          className="space-y-3 pb-4"
          action={async (formData) => {
            const result = await updateMyEmailAction(formData);
            if (result?.error === "exists") setError(t("userExists"));
            else if (result?.error === "password") setError(t("wrongPassword"));
            else if (result?.error) setError(t("checkFields"));
            else done(t("saved"));
          }}
        >
          <Field label={t("email")}>
            <input name="email" type="email" dir="ltr" defaultValue={profile.email} required className={fieldClass} />
          </Field>
          <Field label={t("currentPassword")}>
            <PasswordField name="currentPassword" required autoComplete="current-password" />
          </Field>
          {error ? <Note tone="danger">{error}</Note> : null}
          <Button type="submit" size="lg">
            {t("save")}
          </Button>
        </form>
      </Sheet>

      <Sheet open={sheet === "password"} onClose={() => setSheet(null)} title={t("changePassword")}>
        <form
          className="space-y-3 pb-4"
          action={async (formData) => {
            const result = await updateMyPasswordAction(formData);
            if (!result?.error) return done(t("passwordChanged"));
            setError(
              result.error === "short"
                ? t("passwordTooShort")
                : result.error === "mismatch"
                  ? t("passwordMismatch")
                  : result.error === "password"
                    ? t("wrongPassword")
                    : t("checkFields"),
            );
          }}
        >
          <Field label={t("currentPassword")}>
            <PasswordField name="currentPassword" required autoComplete="current-password" />
          </Field>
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
      </Sheet>
    </div>
  );
}
