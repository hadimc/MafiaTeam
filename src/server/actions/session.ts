"use server";

import { getSessionUser, setSession } from "@/lib/auth";
import { planSessionRenew } from "@/lib/sessionLifetime";

export async function renewAppSession(): Promise<{ ok: true } | { ok: false; error: "signedOut" }> {
  const user = await getSessionUser();
  const plan = planSessionRenew(user);
  if (!plan.ok || !user) return { ok: false, error: "signedOut" };
  await setSession({
    id: user.id,
    activeGroupId: user.activeGroupId,
    days: plan.days,
  });
  return { ok: true };
}
