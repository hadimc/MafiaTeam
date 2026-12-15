"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth";
import { inviteUrl, issueToken, uniqueUsername } from "@/lib/tokens";
import { sendMail } from "@/lib/mail";
import type { LinkResult } from "@/server/actions/users";

function emailOf(value: string) {
  return value.trim().toLowerCase();
}

function isEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function revalidatePlatformUsers() {
  revalidatePath("/platform");
  revalidatePath("/platform/users");
  revalidatePath("/platform/users/new");
}

/** Create a platform account; optionally attach to a Group and/or set a password. */
export async function platformCreateUserAction(formData: FormData): Promise<LinkResult> {
  await requireSuperAdmin();

  const displayName = String(formData.get("displayName") ?? "").trim();
  const displayNameEn = String(formData.get("displayNameEn") ?? "").trim() || displayName;
  const email = emailOf(String(formData.get("email") ?? ""));
  const usernameRaw = String(formData.get("username") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const groupId = String(formData.get("groupId") ?? "").trim();
  const asAdmin = String(formData.get("isAdmin") ?? "") === "on";

  if (!displayName || !isEmail(email)) return { error: "invalid" };
  if (password && password.length < 8) return { error: "short" };

  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) {
    if (!groupId) return { error: "exists" };
    const already = await prisma.groupMembership.findUnique({
      where: { userId_groupId: { userId: exists.id, groupId } },
    });
    if (already) return { error: "exists" };
    const group = await prisma.group.findUnique({ where: { id: groupId } });
    if (!group) return { error: "invalid" };
    await prisma.groupMembership.create({
      data: { userId: exists.id, groupId, role: asAdmin ? "admin" : "member" },
    });
    revalidatePlatformUsers();
    return {};
  }

  if (usernameRaw) {
    const taken = await prisma.user.findUnique({ where: { username: usernameRaw } });
    if (taken) return { error: "exists" };
  }

  if (groupId) {
    const group = await prisma.group.findUnique({ where: { id: groupId } });
    if (!group) return { error: "invalid" };
  }

  const username = usernameRaw || (await uniqueUsername(email.split("@")[0] ?? displayName));
  const user = await prisma.user.create({
    data: {
      username,
      email,
      displayName,
      displayNameEn,
      enabled: true,
      emailVerifiedAt: password ? new Date() : null,
      ...(password ? { passwordHash: bcrypt.hashSync(password, 10) } : {}),
      ...(groupId
        ? { memberships: { create: { groupId, role: asAdmin ? "admin" : "member" } } }
        : {}),
    },
  });

  if (password) {
    revalidatePlatformUsers();
    return {};
  }

  const token = await issueToken(user.id, "invite", 24 * 7);
  const url = inviteUrl(token);
  const mail = await sendMail({
    to: email,
    subject: "MafiaTeam invitation",
    text: `You were invited to MafiaTeam.\nSet your password:\n${url}\nThis link expires in 7 days.`,
  });
  revalidatePlatformUsers();
  return { url, delivered: mail.delivered, skipped: mail.delivered ? undefined : mail.skipped };
}

export async function platformSetUserEnabledAction(userId: string, enabled: boolean) {
  const admin = await requireSuperAdmin();
  if (admin.id === userId) return { error: "self" as const };

  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) return { error: "not_found" as const };

  await prisma.user.update({ where: { id: userId }, data: { enabled } });
  revalidatePlatformUsers();
  revalidatePath(`/platform/users`);
}
