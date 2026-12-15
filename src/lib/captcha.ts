/**
 * Cloudflare Turnstile verification.
 * In non-production, if TURNSTILE_SECRET_KEY is unset, accepts token "dev-ok" only.
 * Production always requires a real secret + siteverify success.
 */
export async function verifyCaptcha(token: string): Promise<boolean> {
  const trimmed = token.trim();
  if (!trimmed) return false;

  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) {
    if (process.env.NODE_ENV === "production") return false;
    return trimmed === "dev-ok";
  }

  try {
    const body = new URLSearchParams();
    body.set("secret", secret);
    body.set("response", trimmed);
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body,
      headers: { "content-type": "application/x-www-form-urlencoded" },
      cache: "no-store",
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: boolean };
    return Boolean(data.success);
  } catch {
    return false;
  }
}

export function turnstileSiteKey() {
  return process.env.TURNSTILE_SITE_KEY?.trim() || "";
}

export function captchaDevBypassEnabled() {
  return process.env.NODE_ENV !== "production" && !process.env.TURNSTILE_SECRET_KEY?.trim();
}
