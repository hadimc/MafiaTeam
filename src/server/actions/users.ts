"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireGroupAdmin, requireUser } from "@/lib/auth";
import { inviteUrl, issueToken, uniqueUsername, consumeToken } from "@/lib/tokens";
import { sendMail } from "@/lib/mail";
import { issuePasswordReset } from "@/lib/passwordReset";

function emailOf(value: string) {
  return value.trim().toLowerCase();
}

function isEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export type LinkResult = {
  error?: string;
  url?: string;
  delivered?: boolean;
  skipped?: "placeholder" | "unconfigured" | "error";
};

async function adminGroup() {
  const admin = await requireGroupAdmin();
  return { admin, groupId: admin.activeGroupId! };
}

async function countGroupAdmins(groupId: string) {
  return prisma.groupMembership.count({
    where: { groupId, role: "admin", user: { enabled: true } },
  });
}

export async function inviteUserAction(formData: FormData): Promise<LinkResult> {
  const { groupId } = await adminGroup();
  const displayName = String(formData.get("displayName") ?? "").trim();
  const displayNameEn = String(formData.get("displayNameEn") ?? "").trim() || displayName;
  const email = emailOf(String(formData.get("email") ?? ""));
  const asAdmin = String(formData.get("isAdmin") ?? "") === "on";
  if (!displayName || !isEmail(email)) return { error: "invalid" };

  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) {
    const already = await prisma.groupMembership.findUnique({
      where: { userId_groupId: { userId: exists.id, groupId } },
    });
    if (already) return { error: "exists" };
    await prisma.groupMembership.create({
      data: { userId: exists.id, groupId, role: asAdmin ? "admin" : "member" },
    });
    revalidatePath("/admin/users");
    return {};
  }

  const user = await prisma.user.create({
    data: {
      username: await uniqueUsername(email.split("@")[0] ?? displayName),
      email,
      displayName,
      displayNameEn,
      enabled: true,
      memberships: {
        create: { groupId, role: asAdmin ? "admin" : "member" },
      },
    },
  });

  const token = await issueToken(user.id, "invite", 24 * 7);
  const url = inviteUrl(token);
  const mail = await sendMail({
    to: email,
    subject: "Persian Mafia Unlimited invitation",
    text: `You were invited to Persian Mafia Unlimited.\nSet your password:\n${url}\nThis link expires in 7 days.`,
  });
  revalidatePath("/admin/users");
  return { url, delivered: mail.delivered, skipped: mail.delivered ? undefined : mail.skipped };
}

export async function updateUserAction(userId: string, formData: FormData): Promise<{ error?: string } | void> {
  const { admin, groupId } = await adminGroup();
  const displayName = String(formData.get("displayName") ?? "").trim();
  const displayNameEn = String(formData.get("displayNameEn") ?? "").trim() || displayName;
  const email = emailOf(String(formData.get("email") ?? ""));
  const password = String(formData.get("password") ?? "");
  const asAdmin = String(formData.get("isAdmin") ?? "") === "on";
  if (!displayName || !isEmail(email)) return { error: "invalid" };

  const membership = await prisma.groupMembership.findUnique({
    where: { userId_groupId: { userId, groupId } },
    include: { user: true },
  });
  if (!membership) return { error: "not_found" };
  const target = membership.user;

  const clash = await prisma.user.findFirst({ where: { email, NOT: { id: userId } } });
  if (clash) return { error: "exists" };

  if (membership.role === "admin" && !asAdmin) {
    if ((await countGroupAdmins(groupId)) <= 1) return { error: "last_admin" };
  }
  if (target.id === admin.id && !asAdmin) return { error: "self" };

  await prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      data: {
        displayName,
        displayNameEn,
        email,
        ...(password.length >= 8 ? { passwordHash: bcrypt.hashSync(password, 10) } : {}),
      },
    }),
    prisma.groupMembership.update({
      where: { userId_groupId: { userId, groupId } },
      data: { role: asAdmin ? "admin" : "member" },
    }),
  ]);
  revalidatePath("/admin/users");
  revalidatePath(`/admin/users/${userId}`);
}

export async function setUserEnabledAction(userId: string, enabled: boolean) {
  const { admin, groupId } = await adminGroup();
  if (admin.id === userId) return { error: "self" };
  const membership = await prisma.groupMembership.findUnique({
    where: { userId_groupId: { userId, groupId } },
    include: { user: true },
  });
  if (!membership) return { error: "not_found" };
  if (membership.role === "admin" && !enabled) {
    if ((await countGroupAdmins(groupId)) <= 1) return { error: "last_admin" };
  }
  await prisma.user.update({ where: { id: userId }, data: { enabled } });
  revalidatePath("/admin/users");
  revalidatePath(`/admin/users/${userId}`);
}

export async function sendResetLinkAction(userId: string): Promise<LinkResult> {
  const { groupId } = await adminGroup();
  const membership = await prisma.groupMembership.findUnique({
    where: { userId_groupId: { userId, groupId } },
    include: { user: true },
  });
  if (!membership) return { error: "not_found" };
  const { url, mail } = await issuePasswordReset(membership.user);
  return { url, delivered: mail.delivered, skipped: mail.delivered ? undefined : mail.skipped };
}

export async function resendInviteAction(userId: string): Promise<LinkResult> {
  const { groupId } = await adminGroup();
  const membership = await prisma.groupMembership.findUnique({
    where: { userId_groupId: { userId, groupId } },
    include: { user: true },
  });
  if (!membership) return { error: "not_found" };
  const user = membership.user;
  const token = await issueToken(user.id, "invite", 24 * 7);
  const url = inviteUrl(token);
  const mail = await sendMail({
    to: user.email,
    subject: "Persian Mafia Unlimited invitation",
    text: `You were invited to Persian Mafia Unlimited.\nSet your password:\n${url}\nThis link expires in 7 days.`,
  });
  return { url, delivered: mail.delivered, skipped: mail.delivered ? undefined : mail.skipped };
}

export async function deleteUserAction(userId: string) {
  const { admin, groupId } = await adminGroup();
  if (admin.id === userId) return { error: "self" };
  const membership = await prisma.groupMembership.findUnique({
    where: { userId_groupId: { userId, groupId } },
    include: {
      user: { include: { gamePlayers: true, registrations: true } },
    },
  });
  if (!membership) return { error: "not_found" };
  const target = membership.user;
  // Remove from this Group only; delete account if no other memberships and unused
  await prisma.groupMembership.delete({
    where: { userId_groupId: { userId, groupId } },
  });
  const other = await prisma.groupMembership.count({ where: { userId } });
  if (
    other === 0 &&
    target.gamePlayers.length === 0 &&
    target.registrations.length === 0
  ) {
    await prisma.user.delete({ where: { id: userId } });
  }
  revalidatePath("/admin/users");
}

function passwordOk(hash: string | null, password: string) {
  return Boolean(hash && password && bcrypt.compareSync(password, hash));
}

export async function updateMyProfileAction(formData: FormData): Promise<{ error?: string } | void> {
  const user = await requireUser();
  const displayName = String(formData.get("displayName") ?? "").trim();
  if (!displayName) return { error: "invalid" };
  const displayNameEn = String(formData.get("displayNameEn") ?? "").trim() || displayName;

  await prisma.user.update({
    where: { id: user.id },
    data: { displayName, displayNameEn },
  });
  revalidatePath("/profile");
  revalidatePath("/dashboard");
  revalidatePath("/");
}

export async function updateMyEmailAction(formData: FormData): Promise<{ error?: string } | void> {
  const session = await requireUser();
  const email = emailOf(String(formData.get("email") ?? ""));
  const currentPassword = String(formData.get("currentPassword") ?? "");
  if (!isEmail(email)) return { error: "invalid" };

  const user = await prisma.user.findUnique({ where: { id: session.id } });
  if (!user) return { error: "not_found" };
  if (!passwordOk(user.passwordHash, currentPassword)) return { error: "password" };

  const clash = await prisma.user.findFirst({ where: { email, NOT: { id: user.id } } });
  if (clash) return { error: "exists" };

  await prisma.user.update({
    where: { id: user.id },
    data: { email, emailVerifiedAt: null },
  });
  revalidatePath("/profile");
}

export async function updateMyPasswordAction(formData: FormData): Promise<{ error?: string } | void> {
  const session = await requireUser();
  const currentPassword = String(formData.get("currentPassword") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password.length < 8) return { error: "short" };
  if (password !== confirm) return { error: "mismatch" };

  const user = await prisma.user.findUnique({ where: { id: session.id } });
  if (!user) return { error: "not_found" };
  if (!passwordOk(user.passwordHash, currentPassword)) return { error: "password" };

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: bcrypt.hashSync(password, 10) },
  });
  revalidatePath("/profile");
}

export async function setPasswordWithTokenAction(
  kind: "invite" | "reset",
  token: string,
  formData: FormData,
) {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password.length < 8) return { error: "short" };
  if (password !== confirm) return { error: "mismatch" };

  const user = await consumeToken(token, kind);
  if (!user) return { error: "expired" };
  if (!user.enabled) return { error: "disabled" };

  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: bcrypt.hashSync(password, 10),
      ...(kind === "invite" ? { emailVerifiedAt: new Date() } : {}),
    },
  });
  return { ok: true as const };
}
