"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { platformSetGroupEnabledAction } from "@/server/actions/platform";

export function GroupSuspendButton({ groupId, enabled }: { groupId: string; enabled: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();

  return (
    <Button
      type="button"
      size="sm"
      variant={enabled ? "danger" : "secondary"}
      className="w-auto shrink-0"
      disabled={pending}
      onClick={() => {
        start(async () => {
          await platformSetGroupEnabledAction(groupId, !enabled);
          router.refresh();
        });
      }}
    >
      {enabled ? "Suspend" : "Unsuspend"}
    </Button>
  );
}
