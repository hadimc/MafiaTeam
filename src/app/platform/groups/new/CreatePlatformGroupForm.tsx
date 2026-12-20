"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Field, Note, Panel, fieldClass } from "@/components/ui";
import { platformCreateGroupAction } from "@/server/actions/platform";
import { InviteOutcome, inviteErrorText } from "../../InviteOutcome";

export function CreatePlatformGroupForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [result, setResult] = useState<Awaited<ReturnType<typeof platformCreateGroupAction>> | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(formData: FormData) {
    setError(null);
    setPending(true);
    const created = await platformCreateGroupAction(formData);
    setPending(false);
    if (created.error) {
      setError(inviteErrorText(created.error));
      setGroupId(created.groupId ?? null);
      setResult(created.groupId ? created : null);
      return;
    }
    setResult(created);
    setGroupId(created.groupId ?? null);
    router.refresh();
    if (!created.url) router.push("/platform");
  }

  return (
    <div className="space-y-4">
      <form action={submit}>
        <Panel className="space-y-3">
          <Field label="Group name (Farsi)">
            <input name="name" required className={fieldClass} />
          </Field>
          <Field label="Group name (English)">
            <input name="nameEn" dir="ltr" className={fieldClass} />
          </Field>
          <p className="pt-2 text-sm font-semibold text-ink">Invite someone into this group</p>
          <p className="text-sm text-muted">Optional. Leave blank to create the group and invite later.</p>
          <Field label="Their name">
            <input name="displayName" className={fieldClass} />
          </Field>
          <Field label="Their name (English)">
            <input name="displayNameEn" dir="ltr" className={fieldClass} />
          </Field>
          <Field label="Email">
            <input name="email" type="email" dir="ltr" className={fieldClass} />
          </Field>
          <label className="flex min-h-11 items-center gap-3 text-[15px]">
            <input type="checkbox" name="isAdmin" defaultChecked className="h-5 w-5 accent-[var(--accent)]" />
            Make them the group admin
          </label>
          {error ? <Note tone="danger">{error}</Note> : null}
          <Button type="submit" size="lg" disabled={pending}>
            Create group
          </Button>
        </Panel>
      </form>
      <InviteOutcome result={result} />
      {groupId && result?.url ? (
        <p className="text-sm">
          <Link href="/platform" className="font-semibold text-accent">
            Back to groups
          </Link>
        </p>
      ) : null}
    </div>
  );
}
