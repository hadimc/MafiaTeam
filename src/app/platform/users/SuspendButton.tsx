"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { platformSetUserEnabledAction } from "@/server/actions/platform";

export function SuspendButton({
  userId,
  enabled,
  disabled,
}: {
  userId: string;
  enabled: boolean;
  disabled?: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();

  return (
    <Button
      type="button"
      size="sm"
      variant={enabled ? "danger" : "secondary"}
      className="w-auto shrink-0"
      disabled={disabled || pending}
      onClick={() => {
        start(async () => {
          await platformSetUserEnabledAction(userId, !enabled);
          router.refresh();
        });
      }}
    >
      {enabled ? "Suspend" : "Unsuspend"}
    </Button>
  );
}
