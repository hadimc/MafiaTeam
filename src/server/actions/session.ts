"use server";

import { getSessionUser, setSession, takeRefreshHandoff } from "@/lib/auth";
import { rotateRefreshToken } from "@/lib/appSession";
import { pickActiveGroupId } from "@/lib/group";
import { prisma } from "@/lib/db";
import { hitRateLimit } from "@/lib/rateLimit";
import { APP_COOKIE_HOURS } from "@/lib/sessionLifetime";
import { hashToken } from "@/lib/tokens";

export async function claimAppRefreshToken(): Promise<
  { ok: true; token: string } | { ok: false; error: "none" }
> {
  const token = await takeRefreshHandoff();
  if (!token) return { ok: false, error: "none" };
  return { ok: true, token };
}

export async function refreshAppSession(
  raw: string,
): Promise<{ ok: true; token: string } | { ok: false; error: "signedOut" }> {
  const token = String(raw ?? "").trim();
  if (!token || hitRateLimit(`refresh:${hashToken(token).slice(0, 16)}`, 15 * 60 * 1000, 30)) {
    return { ok: false, error: "signedOut" };
  }
  const rotated = await rotateRefreshToken(token);
  if (!rotated) return { ok: false, error: "signedOut" };

  const current = await getSessionUser();
  const memberships = await prisma.groupMembership.findMany({
    where: { userId: rotated.userId, group: { enabled: true } },
    select: { groupId: true },
  });
  const preferred = current?.id === rotated.userId ? current.activeGroupId : null;
  await setSession({
    id: rotated.userId,
    activeGroupId: pickActiveGroupId(memberships, preferred),
    hours: APP_COOKIE_HOURS,
  });
  return { ok: true, token: rotated.token };
}
