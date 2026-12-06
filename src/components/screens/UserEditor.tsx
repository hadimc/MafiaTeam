"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLang } from "@/lib/lang";
import { Button, Field, Note, PageHeader, Panel, PasswordField, Sheet, fieldClass } from "@/components/ui";
import { CopyLink } from "@/components/CopyLink";
import {
  deleteUserAction,
  resendInviteAction,
  sendResetLinkAction,
  setUserEnabledAction,
  updateUserAction,
} from "@/server/actions/users";

type User = {
  id: string;
  username: string;
  email: string;
  displayName: string;
  displayNameEn: string;
  isAdmin: boolean;
  enabled: boolean;
  hasPassword: boolean;
};

export function UserEditor({ user }: { user: User }) {
  const { t, name } = useLang();
  const router = useRouter();
  const [url, setUrl] = useState<string | null>(null);
  const [delivered, setDelivered] = useState(false);
  const [skipped, setSkipped] = useState<"placeholder" | "unconfigured" | "error" | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  function explain(code?: string) {
    if (code === "exists") return t("userExists");
    if (code === "in_use") return t("userInUse");
    if (code === "last_admin" || code === "self") return t("lastAdmin");
    if (code) return t("checkFields");
    return null;
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      <PageHeader title={name(user)} sub={<span dir="ltr">@{user.username}</span>} backHref="/admin/users" />

      <form
        action={async (formData) => {
          const result = await updateUserAction(user.id, formData);
          setError(explain(result?.error));
          setSaved(!result?.error);
          if (!result?.error) router.refresh();
        }}
      >
        <Panel className="space-y-3">
          <Field label={t("nameFa")}>
            <input name="displayName" defaultValue={user.displayName} required dir="rtl" className={fieldClass} />
          </Field>
          <Field label={t("nameEn")}>
            <input name="displayNameEn" defaultValue={user.displayNameEn} dir="ltr" className={fieldClass} />
          </Field>
          <Field label={t("email")}>
            <input name="email" type="email" dir="ltr" defaultValue={user.email} required className={fieldClass} />
          </Field>
          <Field label={t("newPassword")}>
            <PasswordField name="password" minLength={8} placeholder="••••••••" autoComplete="new-password" />
          </Field>
          <label className="flex min-h-11 items-center gap-3 text-[15px]">
            <input type="checkbox" name="isAdmin" defaultChecked={user.isAdmin} className="h-5 w-5 accent-[var(--accent)]" />
            {t("makeAdmin")}
          </label>
          {error ? <Note tone="danger">{error}</Note> : null}
          {saved ? <Note tone="ok">{t("saved")}</Note> : null}
          <Button type="submit" size="lg">
            {t("save")}
          </Button>
        </Panel>
      </form>

      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="secondary"
          onClick={async () => {
            const result = await setUserEnabledAction(user.id, !user.enabled);
            setError(explain(result?.error));
            if (!result?.error) router.refresh();
          }}
        >
          {user.enabled ? t("disableAccount") : t("enableAccount")}
        </Button>
        <Button
          variant="secondary"
          disabled={sending}
          onClick={async () => {
            setSending(true);
            setError(null);
            const result = user.hasPassword ? await sendResetLinkAction(user.id) : await resendInviteAction(user.id);
            setSending(false);
            if (result.url) {
              setUrl(result.url);
              setDelivered(Boolean(result.delivered));
              setSkipped(result.skipped ?? null);
            }
            setError(explain(result.error));
          }}
        >
          {sending ? t("sending") : user.hasPassword ? t("sendReset") : t("resendInvite")}
        </Button>
      </div>

      {url ? (
        <div className="space-y-2">
          <Note tone={delivered ? "ok" : "info"}>
            {delivered ? t("emailSent") : skipped === "placeholder" ? t("placeholderEmail") : t("emailNotSent")}
          </Note>
          <CopyLink url={url} />
        </div>
      ) : null}

      <Button variant="danger" onClick={() => setConfirmDelete(true)}>
        {t("deleteUser")}
      </Button>

      <Sheet open={confirmDelete} onClose={() => setConfirmDelete(false)} title={t("deleteUser")}>
        <p className="mb-4 px-1 text-[15px] leading-7">{t("deleteUserWarn")}</p>
        <div className="space-y-2 pb-3">
          <Button
            variant="danger"
            size="lg"
            onClick={async () => {
              const result = await deleteUserAction(user.id);
              setConfirmDelete(false);
              if (result?.error) setError(explain(result.error));
              else router.push("/admin/users");
            }}
          >
            {t("deleteUser")}
          </Button>
          <Button variant="quiet" onClick={() => setConfirmDelete(false)}>
            {t("cancel")}
          </Button>
        </div>
      </Sheet>
    </div>
  );
}
