"use client";

import { Note } from "@/components/ui";
import { CopyLink } from "@/components/CopyLink";

type InviteResult = { error?: string; url?: string; delivered?: boolean };

export function inviteErrorText(error: string | undefined) {
  if (error === "exists") return "That email is already in this group.";
  if (error === "missing") return "Enter a group name.";
  if (error === "invalid") return "Enter a name and a valid email.";
  if (error === "not_found") return "That group no longer exists.";
  return error ? "Could not save that. Try again." : null;
}

export function InviteOutcome({ result }: { result: InviteResult | null }) {
  if (!result || result.error || !result.url) return null;
  return (
    <div className="space-y-2">
      <Note tone={result.delivered ? "ok" : "info"}>
        {result.delivered
          ? "Invite email sent. You can also copy the link."
          : "Invite email was not delivered. Copy the link and send it yourself."}
      </Note>
      <CopyLink url={result.url} />
    </div>
  );
}
