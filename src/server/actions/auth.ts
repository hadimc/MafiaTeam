"use server";

import bcrypt from "bcryptjs";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import {
  appShellRequest,
  clearSession,
  getSessionUser,
  safeNextPath,
  setRefreshHandoff,
  setSession,
  takeRefreshHandoff,
} from "@/lib/auth";
import { verifyCaptcha } from "@/lib/captcha";
import { sendMail } from "@/lib/mail";
import { issuePasswordReset } from "@/lib/passwordReset";
import { hitRateLimit } from "@/lib/rateLimit";
import { issueToken, uniqueUsername, verifyUrl, consumeToken } from "@/lib/tokens";
import { APP_COOKIE_HOURS, APP_SESSION_DAYS } from "@/lib/sessionLifetime";
import { revokeRefreshTokens } from "@/lib/appSession";

export type AuthState = { error?: string } | null;
export type ForgotState = { error?: string; sent?: boolean } | null;
export type SignupState = { error?: string; sent?: boolean; verified?: boolean } | null;

/** Local/dev: skip email verification. Production always requires it unless SKIP_EMAIL_VERIFY=1. */
function skipEmailVerification() {
  if (process.env.SKIP_EMAIL_VERIFY === "1") return true;
  return process.env.NODE_ENV !== "production";
}

const RESET_COOLDOWN_MS = 60_000;

export async function loginAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const login = String(formData.get("username") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!login || !password) return { error: "missing" };

  const ip = await requestIp();
  if (
    hitRateLimit(`login:id:${login}`, 15 * 60 * 1000, 20) ||
    hitRateLimit(`login:ip:${ip}`, 15 * 60 * 1000, 40)
  ) {
    return { error: "rate" };
  }

  const user = await prisma.user.findFirst({
    where: { OR: [{ username: login }, { email: login }] },
  });
  if (!user || !user.passwordHash) return { error: "invalid" };
  if (!user.enabled) return { error: "disabled" };
  if (!bcrypt.compareSync(password, user.passwordHash)) return { error: "invalid" };

  const memberships = await prisma.groupMembership.findMany({
    where: { userId: user.id },
    select: { groupId: true },
  });
  const { pickActiveGroupId } = await import("@/lib/group");
  const activeGroupId = pickActiveGroupId(memberships, null);

  if (await appShellRequest()) {
    await setSession({ id: user.id, activeGroupId, hours: APP_COOKIE_HOURS });
    const refresh = await issueToken(user.id, "refresh", APP_SESSION_DAYS * 24);
    await setRefreshHandoff(refresh);
  } else {
    await setSession({ id: user.id, activeGroupId });
  }
  redirect(safeNextPath(String(formData.get("next") ?? "")));
}

export async function logoutAction() {
  const user = await getSessionUser();
  if (user) await revokeRefreshTokens(user.id);
  await takeRefreshHandoff();
  await clearSession();
  redirect("/login");
}

async function requestIp() {
  const list = await headers();
  const forwarded = list.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || list.get("x-real-ip") || "local";
}

export async function requestPasswordResetAction(
  _prev: ForgotState,
  formData: FormData,
): Promise<ForgotState> {
  const login = String(formData.get("username") ?? "").trim().toLowerCase();
  if (!login) return { error: "missing" };

  const ip = await requestIp();
  if (
    hitRateLimit(`reset:id:${login}`, RESET_COOLDOWN_MS, 1) ||
    hitRateLimit(`reset:ip:${ip}`, 10 * 60 * 1000, 8)
  ) {
    return { error: "rate" };
  }

  const user = await prisma.user.findFirst({
    where: { OR: [{ username: login }, { email: login }] },
  });
  if (!user || !user.enabled) return { sent: true };

  const recent = await prisma.authToken.findFirst({
    where: {
      userId: user.id,
      type: "reset",
      createdAt: { gt: new Date(Date.now() - RESET_COOLDOWN_MS) },
    },
    select: { id: true },
  });
  if (recent) return { sent: true };

  const { url, mail } = await issuePasswordReset(user);
  if (!mail.delivered && process.env.NODE_ENV !== "production") {
    console.info("[auth] password reset URL (dev only):", url);
  } else if (!mail.delivered) {
    console.info("[auth] password reset issued; email was not sent");
  }
  return { sent: true };
}

export async function signupAction(
  _prev: SignupState,
  formData: FormData,
): Promise<SignupState> {
  const usernameRaw = String(formData.get("username") ?? "").trim().toLowerCase();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const displayName = String(formData.get("displayName") ?? "").trim();
  const displayNameEn = String(formData.get("displayNameEn") ?? "").trim() || displayName;
  const password = String(formData.get("password") ?? "");
  const captchaToken = String(formData.get("cf-turnstile-response") ?? formData.get("captcha") ?? "");

  if (!usernameRaw || !email || !displayName || password.length < 8) {
    return { error: "missing" };
  }

  const ip = await requestIp();
  if (
    hitRateLimit(`signup:ip:${ip}`, 60 * 60 * 1000, 10) ||
    hitRateLimit(`signup:email:${email}`, 60 * 60 * 1000, 3)
  ) {
    return { error: "rate" };
  }

  if (!(await verifyCaptcha(captchaToken))) return { error: "captcha" };

  const username = await uniqueUsername(usernameRaw);
  const existing = await prisma.user.findFirst({
    where: { OR: [{ email }, { username: usernameRaw }] },
  });
  if (existing) return { error: "taken" };

  const verifiedNow = skipEmailVerification();
  const user = await prisma.user.create({
    data: {
      username,
      email,
      displayName,
      displayNameEn,
      passwordHash: bcrypt.hashSync(password, 10),
      enabled: true,
      emailVerifiedAt: verifiedNow ? new Date() : null,
    },
  });

  if (!verifiedNow) {
    const token = await issueToken(user.id, "verify", 48);
    const url = verifyUrl(token);
    const mail = await sendMail({
      to: email,
      subject: "Verify your MafiaTeam email",
      text: `Verify your email for MafiaTeam:\n${url}\nThis link expires in 48 hours.`,
    });
    if (!mail.delivered && process.env.NODE_ENV !== "production") {
      console.info("[auth] verify URL (dev only):", url);
    }
  }

  await setSession({ id: user.id, activeGroupId: null });
  if (verifiedNow) redirect("/groups/new");
  return { sent: true };
}

export async function verifyEmailAction(token: string) {
  const user = await consumeToken(token, "verify");
  if (!user) return { error: "invalid" as const };
  await prisma.user.update({
    where: { id: user.id },
    data: { emailVerifiedAt: new Date() },
  });
  const memberships = await prisma.groupMembership.findMany({
    where: { userId: user.id },
    select: { groupId: true },
  });
  const { pickActiveGroupId } = await import("@/lib/group");
  await setSession({
    id: user.id,
    activeGroupId: pickActiveGroupId(memberships, null),
  });
  redirect("/dashboard");
}
