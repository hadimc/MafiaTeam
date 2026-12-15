"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireGroupAdmin, requireUser, setActiveGroupId } from "@/lib/auth";
import { verifyCaptcha } from "@/lib/captcha";
import { slugifyGroupName } from "@/lib/group";
import {
  removeGroupIconFile,
  saveGroupIconFile,
} from "@/lib/groupIcon";
import { seedGroupDefaults } from "@/lib/groupDefaults";
import { hitRateLimit } from "@/lib/rateLimit";

export type GroupState = { error?: string; ok?: boolean } | null;

async function uniqueGroupSlug(base: string) {
  let slug = slugifyGroupName(base);
  let n = 1;
  while (await prisma.group.findUnique({ where: { slug } })) {
    slug = `${slugifyGroupName(base).slice(0, 40)}-${++n}`;
  }
  return slug;
}

function iconFileFromForm(formData: FormData): File | null {
  const raw = formData.get("icon");
  if (!(raw instanceof File) || raw.size <= 0) return null;
  return raw;
}

export async function createGroupAction(
  _prev: GroupState,
  formData: FormData,
): Promise<GroupState> {
  const user = await requireUser();
  const name = String(formData.get("name") ?? "").trim();
  const nameEn = String(formData.get("nameEn") ?? "").trim() || name;
  const captchaToken = String(formData.get("cf-turnstile-response") ?? formData.get("captcha") ?? "");
  const icon = iconFileFromForm(formData);

  if (!name) return { error: "missing" };

  const dbUser = await prisma.user.findUnique({ where: { id: user.id } });
  if (!dbUser?.emailVerifiedAt) return { error: "verify" };

  if (!(await verifyCaptcha(captchaToken))) return { error: "captcha" };

  if (hitRateLimit(`create-group:${user.id}`, 60 * 60 * 1000, 5)) {
    return { error: "rate" };
  }

  const slug = await uniqueGroupSlug(nameEn);
  const group = await prisma.group.create({
    data: {
      name,
      nameEn,
      slug,
      createdById: user.id,
      memberships: {
        create: { userId: user.id, role: "admin" },
      },
    },
  });

  if (icon) {
    const saved = await saveGroupIconFile(group.id, icon, null);
    if (!("error" in saved)) {
      await prisma.group.update({
        where: { id: group.id },
        data: { iconPath: saved.iconPath },
      });
    }
  }

  await seedGroupDefaults(group.id);
  await setActiveGroupId(user.id, group.id);
  revalidatePath("/");
  redirect("/dashboard");
}

export async function updateGroupAction(
  _prev: GroupState,
  formData: FormData,
): Promise<GroupState> {
  const user = await requireGroupAdmin();
  const groupId = user.activeGroupId!;
  const name = String(formData.get("name") ?? "").trim();
  const nameEn = String(formData.get("nameEn") ?? "").trim() || name;
  const icon = iconFileFromForm(formData);
  const clearIcon = String(formData.get("clearIcon") ?? "") === "on";

  if (!name) return { error: "missing" };

  const group = await prisma.group.findUnique({ where: { id: groupId } });
  if (!group) return { error: "missing" };

  let iconPath = group.iconPath;
  if (clearIcon && iconPath) {
    await removeGroupIconFile(iconPath);
    iconPath = null;
  } else if (icon) {
    const saved = await saveGroupIconFile(groupId, icon, group.iconPath);
    if ("error" in saved) {
      if (saved.error === "type") return { error: "icon_type" };
      if (saved.error === "size") return { error: "icon_size" };
      return { error: "missing" };
    }
    iconPath = saved.iconPath;
  }

  await prisma.group.update({
    where: { id: groupId },
    data: { name, nameEn, iconPath },
  });

  revalidatePath("/");
  revalidatePath("/admin/group");
  revalidatePath("/platform");
  return { ok: true };
}

export async function switchGroupAction(groupId: string) {
  const user = await requireUser();
  const ok = await setActiveGroupId(user.id, groupId);
  if (!ok) redirect("/dashboard");
  revalidatePath("/");
  redirect("/dashboard");
}
