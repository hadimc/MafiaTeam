"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth";
import { inviteUrl, issueToken, uniqueUsername } from "@/lib/tokens";
import { sendMail } from "@/lib/mail";
import { slugifyGroupName } from "@/lib/group";
import { seedGroupDefaults } from "@/lib/groupDefaults";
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
  revalidatePath("/platform/groups/new");
}

function groupLabel(group: { nameEn: string; name: string }) {
  return group.nameEn.trim() || group.name.trim() || "your group";
}

async function uniqueGroupSlug(base: string) {
  let slug = slugifyGroupName(base);
  let n = 1;
  while (await prisma.group.findUnique({ where: { slug } })) {
    slug = `${slugifyGroupName(base).slice(0, 40)}-${++n}`;
  }
  return slug;
}

async function sendGroupInvite(
  user: { id: string; email: string },
  name: string,
): Promise<LinkResult> {
  const token = await issueToken(user.id, "invite", 24 * 7);
  const url = inviteUrl(token);
  const mail = await sendMail({
    to: user.email,
    subject: `Invitation to ${name}`,
    text: `You were invited to ${name}.\nSet your password:\n${url}\nThis link expires in 7 days.`,
  });
  return { url, delivered: mail.delivered, skipped: mail.delivered ? undefined : mail.skipped };
}

/** Add an existing account, or create one and email an invite. */
async function addOrInviteMember(input: {
  groupId: string;
  displayName: string;
  displayNameEn: string;
  email: string;
  asAdmin: boolean;
}): Promise<LinkResult> {
  const email = emailOf(input.email);
  const displayName = input.displayName.trim();
  const displayNameEn = input.displayNameEn.trim() || displayName;
  if (!displayName || !isEmail(email)) return { error: "invalid" };

  const group = await prisma.group.findUnique({ where: { id: input.groupId } });
  if (!group) return { error: "not_found" };
  const label = groupLabel(group);

  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) {
    const already = await prisma.groupMembership.findUnique({
      where: { userId_groupId: { userId: exists.id, groupId: group.id } },
    });
    if (already) return { error: "exists" };
    await prisma.groupMembership.create({
      data: { userId: exists.id, groupId: group.id, role: input.asAdmin ? "admin" : "member" },
    });
    revalidatePlatformUsers();
    if (!exists.passwordHash) return sendGroupInvite(exists, label);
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
        create: { groupId: group.id, role: input.asAdmin ? "admin" : "member" },
      },
    },
  });
  const sent = await sendGroupInvite(user, label);
  revalidatePlatformUsers();
  return sent;
}

export type PlatformGroupResult = LinkResult & { groupId?: string };

/** Create a Group from the platform console, and optionally invite its first admin. */
export async function platformCreateGroupAction(formData: FormData): Promise<PlatformGroupResult> {
  const admin = await requireSuperAdmin();
  const name = String(formData.get("name") ?? "").trim();
  const nameEn = String(formData.get("nameEn") ?? "").trim() || name;
  const email = emailOf(String(formData.get("email") ?? ""));
  const displayName = String(formData.get("displayName") ?? "").trim();
  const displayNameEn = String(formData.get("displayNameEn") ?? "").trim();
  const asAdmin = String(formData.get("isAdmin") ?? "") === "on";
  const wantsInvite = Boolean(email || displayName || displayNameEn);

  if (!name) return { error: "missing" };
  if (wantsInvite && (!displayName || !isEmail(email))) return { error: "invalid" };

  const slug = await uniqueGroupSlug(nameEn);
  const group = await prisma.group.create({
    data: { name, nameEn, slug, createdById: admin.id, enabled: true },
  });
  await seedGroupDefaults(group.id);
  revalidatePlatformUsers();

  if (!wantsInvite) return { groupId: group.id };
  const invited = await addOrInviteMember({
    groupId: group.id,
    displayName,
    displayNameEn,
    email,
    asAdmin,
  });
  return { ...invited, groupId: group.id };
}

export async function platformInviteToGroupAction(formData: FormData): Promise<LinkResult> {
  await requireSuperAdmin();
  const groupId = String(formData.get("groupId") ?? "").trim();
  return addOrInviteMember({
    groupId,
    displayName: String(formData.get("displayName") ?? ""),
    displayNameEn: String(formData.get("displayNameEn") ?? ""),
    email: String(formData.get("email") ?? ""),
    asAdmin: String(formData.get("isAdmin") ?? "") === "on",
  });
}

export async function platformSetGroupEnabledAction(groupId: string, enabled: boolean) {
  await requireSuperAdmin();
  const group = await prisma.group.findUnique({ where: { id: groupId }, select: { id: true } });
  if (!group) return { error: "not_found" as const };
  await prisma.group.update({ where: { id: groupId }, data: { enabled } });
  revalidatePlatformUsers();
  revalidatePath("/");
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
    subject: "Persian Mafia Ultimated invitation",
    text: `You were invited to Persian Mafia Ultimated.\nSet your password:\n${url}\nThis link expires in 7 days.`,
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
