"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Note, Panel, fieldClass } from "@/components/ui";
import { CopyLink } from "@/components/CopyLink";
import { platformCreateUserAction } from "@/server/actions/platform";

type GroupOption = { id: string; label: string };

export function CreateAccountForm({ groups }: { groups: GroupOption[] }) {
  const router = useRouter();
  const [url, setUrl] = useState<string | null>(null);
  const [delivered, setDelivered] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(formData: FormData) {
    setError(null);
    const result = await platformCreateUserAction(formData);
    if (result.error === "exists") setError("Email or username already exists.");
    else if (result.error === "short") setError("Password must be at least 8 characters.");
    else if (result.error) setError("Check the fields and try again.");
    else if (result.url) {
      setUrl(result.url);
      setDelivered(Boolean(result.delivered));
      setDone(true);
      router.refresh();
    } else {
      setDone(true);
      router.push("/platform/users");
      router.refresh();
    }
  }

  return (
    <div className="space-y-4">
      <form action={submit}>
        <Panel className="space-y-3">
          <Field label="Display name">
            <input name="displayName" required className={fieldClass} />
          </Field>
          <Field label="Display name (English)">
            <input name="displayNameEn" dir="ltr" className={fieldClass} />
          </Field>
          <Field label="Email">
            <input name="email" type="email" dir="ltr" required className={fieldClass} />
          </Field>
          <Field label="Username (optional)">
            <input name="username" dir="ltr" autoComplete="off" className={fieldClass} />
          </Field>
          <Field label="Password (optional — leave blank to send invite)">
            <input
              name="password"
              type="password"
              dir="ltr"
              autoComplete="new-password"
              minLength={8}
              className={fieldClass}
            />
          </Field>
          <Field label="Add to Group (optional)">
            <select name="groupId" className={fieldClass} defaultValue="">
              <option value="">No Group yet</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>
          </Field>
          <label className="flex min-h-11 items-center gap-3 text-[15px]">
            <input type="checkbox" name="isAdmin" className="h-5 w-5 accent-[var(--accent)]" />
            Make Group admin (if a Group is selected)
          </label>
          {error ? <Note tone="danger">{error}</Note> : null}
          {done && !url ? <Note tone="ok">Account created.</Note> : null}
          <Button type="submit" size="lg">
            Create account
          </Button>
        </Panel>
      </form>
      {url ? (
        <div className="space-y-2">
          <Note tone={delivered ? "ok" : "info"}>
            {delivered
              ? "Invite email sent. You can also copy the link below."
              : "Invite email was not delivered — copy the link below."}
          </Note>
          <CopyLink url={url} />
        </div>
      ) : null}
    </div>
  );
}
