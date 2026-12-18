"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Note, Panel, fieldClass } from "@/components/ui";
import { platformInviteToGroupAction } from "@/server/actions/platform";
import { InviteOutcome, inviteErrorText } from "../../../InviteOutcome";

export function InviteToGroupForm({ groupId }: { groupId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof platformInviteToGroupAction>> | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(formData: FormData) {
    setError(null);
    setAdded(false);
    setPending(true);
    formData.set("groupId", groupId);
    const invited = await platformInviteToGroupAction(formData);
    setPending(false);
    if (invited.error) {
      setError(inviteErrorText(invited.error));
      setResult(null);
      return;
    }
    setResult(invited.url ? invited : null);
    setAdded(!invited.url);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <form action={submit}>
        <Panel className="space-y-3">
          <Field label="Name">
            <input name="displayName" required className={fieldClass} />
          </Field>
          <Field label="Name (English)">
            <input name="displayNameEn" dir="ltr" className={fieldClass} />
          </Field>
          <Field label="Email">
            <input name="email" type="email" dir="ltr" required className={fieldClass} />
          </Field>
          <label className="flex min-h-11 items-center gap-3 text-[15px]">
            <input type="checkbox" name="isAdmin" className="h-5 w-5 accent-[var(--accent)]" />
            Make them a group admin
          </label>
          {error ? <Note tone="danger">{error}</Note> : null}
          {added ? <Note tone="ok">Added to the group. They can sign in with their existing account.</Note> : null}
          <Button type="submit" size="lg" disabled={pending}>
            Send invite
          </Button>
        </Panel>
      </form>
      <InviteOutcome result={result} />
    </div>
  );
}
