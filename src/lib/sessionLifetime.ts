export const WEB_SESSION_DAYS = 14;
export const APP_SESSION_DAYS = 90;

export function sessionCookieMaxAge(days: number): number {
  return days * 24 * 60 * 60;
}

export function sessionExpiresIn(days: number): string {
  return `${days}d`;
}

export function sessionCookieSecure(nodeEnv: string | undefined): boolean {
  return nodeEnv === "production";
}

export function planSessionRenew(
  user: { id: string } | null,
): { ok: true; days: number } | { ok: false; error: "signedOut" } {
  if (!user) return { ok: false, error: "signedOut" };
  return { ok: true, days: APP_SESSION_DAYS };
}
