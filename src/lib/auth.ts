import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { prisma } from "./db";
import { pickActiveGroupId } from "./group";
import {
  APP_COOKIE_HOURS,
  APP_SHELL_COOKIE,
  REFRESH_HANDOFF_COOKIE,
  REFRESH_HANDOFF_SECONDS,
  WEB_SESSION_DAYS,
  sessionCookieMaxAge,
  sessionCookieMaxAgeHours,
  sessionCookieSecure,
  sessionExpiresIn,
} from "./sessionLifetime";

const COOKIE = "mt_session";

export type SessionUser = {
  id: string;
  username: string;
  displayName: string;
  displayNameEn: string;
  isSuperAdmin: boolean;
  activeGroupId: string | null;
  isGroupAdmin: boolean;
};

type SessionPayload = {
  id: string;
  activeGroupId?: string | null;
};

function secret() {
  const value = process.env.SESSION_SECRET;
  if (!value) throw new Error("SESSION_SECRET is not set");
  return new TextEncoder().encode(value);
}

export async function setSession(input: {
  id: string;
  activeGroupId?: string | null;
  days?: number;
  hours?: number;
}) {
  const hours = input.hours;
  const days = hours ? undefined : (input.days ?? WEB_SESSION_DAYS);
  const token = await new SignJWT({
    id: input.id,
    activeGroupId: input.activeGroupId ?? null,
  } satisfies SessionPayload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(hours ? `${hours}h` : sessionExpiresIn(days!))
    .sign(secret());
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: sessionCookieSecure(process.env.NODE_ENV),
    maxAge: hours ? sessionCookieMaxAgeHours(hours) : sessionCookieMaxAge(days!),
  });
}

export async function appShellRequest() {
  const jar = await cookies();
  return jar.get(APP_SHELL_COOKIE)?.value === "1";
}

/** One-minute handoff. The phone moves this into the Keychain and the cookie is deleted. */
export async function setRefreshHandoff(token: string) {
  const jar = await cookies();
  jar.set(REFRESH_HANDOFF_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: sessionCookieSecure(process.env.NODE_ENV),
    maxAge: REFRESH_HANDOFF_SECONDS,
  });
}

export async function takeRefreshHandoff() {
  const jar = await cookies();
  const token = jar.get(REFRESH_HANDOFF_COOKIE)?.value ?? "";
  jar.delete(REFRESH_HANDOFF_COOKIE);
  return token;
}

export async function clearSession() {
  const jar = await cookies();
  jar.delete(COOKIE);
}

async function loadSessionUser(payload: SessionPayload): Promise<SessionUser | null> {
  const user = await prisma.user.findUnique({
    where: { id: payload.id },
    include: {
      memberships: {
        where: { group: { enabled: true } },
        select: { groupId: true, role: true },
      },
    },
  });
  if (!user || !user.enabled) return null;

  const activeGroupId = pickActiveGroupId(user.memberships, payload.activeGroupId);
  const activeMembership = user.memberships.find((m) => m.groupId === activeGroupId);

  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    displayNameEn: user.displayNameEn,
    isSuperAdmin: user.isSuperAdmin,
    activeGroupId,
    isGroupAdmin: activeMembership?.role === "admin",
  };
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    const id = String(payload.id ?? "");
    if (!id) return null;
    return loadSessionUser({
      id,
      activeGroupId: payload.activeGroupId ? String(payload.activeGroupId) : null,
    });
  } catch {
    return null;
  }
}

export async function requireUser(next?: string) {
  const user = await getSessionUser();
  if (!user) {
    const dest =
      next && next.startsWith("/") && !next.startsWith("//")
        ? `/login?next=${encodeURIComponent(next)}`
        : "/login";
    redirect(dest);
  }
  return user;
}

export function safeNextPath(raw: string | null | undefined) {
  if (!raw) return "/dashboard";
  if (!raw.startsWith("/") || raw.startsWith("//")) return "/dashboard";
  return raw;
}

/** Group admin of the active Group. Replaces legacy requireAdmin. */
export async function requireGroupAdmin() {
  const user = await requireUser();
  if (!user.activeGroupId || !user.isGroupAdmin) redirect("/dashboard");
  return user;
}

/** @deprecated Use requireGroupAdmin — alias during migration. */
export const requireAdmin = requireGroupAdmin;

export async function requireSuperAdmin() {
  const user = await requireUser();
  if (!user.isSuperAdmin) redirect("/dashboard");
  return user;
}

export async function requireActiveGroup() {
  const user = await requireUser();
  if (!user.activeGroupId) redirect("/dashboard");
  return { user, groupId: user.activeGroupId };
}

export async function setActiveGroupId(userId: string, groupId: string | null) {
  if (groupId) {
    const membership = await prisma.groupMembership.findUnique({
      where: { userId_groupId: { userId, groupId } },
      select: { id: true, group: { select: { enabled: true } } },
    });
    if (!membership?.group.enabled) return false;
  }
  if (await appShellRequest()) {
    await setSession({ id: userId, activeGroupId: groupId, hours: APP_COOKIE_HOURS });
  } else {
    await setSession({ id: userId, activeGroupId: groupId });
  }
  return true;
}

export function locName(user: { displayName: string; displayNameEn: string }) {
  return user.displayNameEn?.trim() || user.displayName;
}
