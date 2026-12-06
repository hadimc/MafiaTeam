"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLang } from "@/lib/lang";
import { Button, Field, Note, PageHeader, Panel, fieldClass } from "@/components/ui";
import { CopyLink } from "@/components/CopyLink";
import { inviteUserAction } from "@/server/actions/users";

export default function InviteUserPage() {
  const { t } = useLang();
  const router = useRouter();
  const [url, setUrl] = useState<string | null>(null);
  const [delivered, setDelivered] = useState(false);
  const [skipped, setSkipped] = useState<"placeholder" | "unconfigured" | "error" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(formData: FormData) {
    setError(null);
    const result = await inviteUserAction(formData);
    if (result.error === "exists") setError(t("userExists"));
    else if (result.error) setError(t("checkFields"));
    if (result.url) {
      setUrl(result.url);
      setDelivered(Boolean(result.delivered));
      setSkipped(result.skipped ?? null);
      router.refresh();
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      <PageHeader title={t("inviteUser")} backHref="/admin/users" />
      <form action={submit}>
        <Panel className="space-y-3">
          <Field label={t("nameFa")}>
            <input name="displayName" required dir="rtl" className={fieldClass} />
          </Field>
          <Field label={t("nameEn")}>
            <input name="displayNameEn" dir="ltr" className={fieldClass} />
          </Field>
          <Field label={t("email")}>
            <input name="email" type="email" dir="ltr" required className={fieldClass} />
          </Field>
          <label className="flex min-h-11 items-center gap-3 text-[15px]">
            <input type="checkbox" name="isAdmin" className="h-5 w-5 accent-[var(--accent)]" />
            {t("makeAdmin")}
          </label>
          {error ? <Note tone="danger">{error}</Note> : null}
          <Button type="submit" size="lg">
            {t("sendInvite")}
          </Button>
        </Panel>
      </form>
      {url ? (
        <div className="space-y-2">
          <Note tone={delivered ? "ok" : "info"}>
            {delivered ? t("emailSent") : skipped === "placeholder" ? t("placeholderEmail") : t("emailNotSent")}
          </Note>
          <CopyLink url={url} />
        </div>
      ) : null}
    </div>
  );
}
