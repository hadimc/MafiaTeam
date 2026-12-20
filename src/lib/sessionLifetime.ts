export const WEB_SESSION_DAYS = 14;
/** How long the phone may stay signed in. This lives in the Keychain, not in the web view. */
export const APP_SESSION_DAYS = 90;
/** Cookie the web view is allowed to hold. A copy of it dies the same day. */
export const APP_COOKIE_HOURS = 12;
export const APP_SHELL_COOKIE = "mt_app";
export const REFRESH_HANDOFF_COOKIE = "mt_refresh";
export const REFRESH_HANDOFF_SECONDS = 60;

export function sessionCookieMaxAge(days: number): number {
  return days * 24 * 60 * 60;
}

export function sessionCookieMaxAgeHours(hours: number): number {
  return hours * 60 * 60;
}

export function sessionExpiresIn(days: number): string {
  return `${days}d`;
}

export function sessionCookieSecure(nodeEnv: string | undefined): boolean {
  return nodeEnv === "production";
}

export function planAppCookie(
  user: { id: string } | null,
): { ok: true; hours: number } | { ok: false; error: "signedOut" } {
  if (!user) return { ok: false, error: "signedOut" };
  return { ok: true, hours: APP_COOKIE_HOURS };
}
