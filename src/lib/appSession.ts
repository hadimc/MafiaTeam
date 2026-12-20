import { prisma } from "./db";
import { APP_SESSION_DAYS } from "./sessionLifetime";
import { hashToken, issueToken } from "./tokens";

export type RefreshRow = {
  type: string;
  usedAt: Date | null;
  expiresAt: Date;
};

/** A spent refresh token means someone reused it. Anything else invalid is just a reject. */
export function decideRefresh(row: RefreshRow | null, now: Date): "reject" | "reuse" | "rotate" {
  if (!row || row.type !== "refresh") return "reject";
  if (row.expiresAt.getTime() <= now.getTime()) return "reject";
  if (row.usedAt) return "reuse";
  return "rotate";
}

export async function revokeRefreshTokens(userId: string) {
  await prisma.authToken.updateMany({
    where: { userId, type: "refresh", usedAt: null },
    data: { usedAt: new Date() },
  });
}

/**
 * Check a refresh token and, when it is valid, replace it.
 * The raw token is returned once so the phone can store the replacement.
 */
export async function rotateRefreshToken(raw: string) {
  const token = raw.trim();
  if (!token) return null;
  const now = new Date();
  const row = await prisma.authToken.findUnique({ where: { tokenHash: hashToken(token) } });
  const decision = decideRefresh(
    row ? { type: row.type, usedAt: row.usedAt, expiresAt: row.expiresAt } : null,
    now,
  );
  if (!row || decision === "reject") return null;
  if (decision === "reuse") {
    await revokeRefreshTokens(row.userId);
    return null;
  }
  const user = await prisma.user.findUnique({
    where: { id: row.userId },
    select: { id: true, enabled: true },
  });
  if (!user?.enabled) return null;
  const next = await issueToken(user.id, "refresh", APP_SESSION_DAYS * 24);
  return { userId: user.id, token: next };
}
