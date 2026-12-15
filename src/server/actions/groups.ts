"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser, setActiveGroupId } from "@/lib/auth";
import { verifyCaptcha } from "@/lib/captcha";
import { slugifyGroupName } from "@/lib/group";
import { seedGroupDefaults } from "@/lib/groupDefaults";
import { hitRateLimit } from "@/lib/rateLimit";

export type GroupState = { error?: string } | null;

async function uniqueGroupSlug(base: string) {
  let slug = slugifyGroupName(base);
  let n = 1;
  while (await prisma.group.findUnique({ where: { slug } })) {
    slug = `${slugifyGroupName(base).slice(0, 40)}-${++n}`;
  }
  return slug;
}

export async function createGroupAction(
  _prev: GroupState,
  formData: FormData,
): Promise<GroupState> {
  const user = await requireUser();
  const name = String(formData.get("name") ?? "").trim();
  const nameEn = String(formData.get("nameEn") ?? "").trim() || name;
  const captchaToken = String(formData.get("cf-turnstile-response") ?? formData.get("captcha") ?? "");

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

  await seedGroupDefaults(group.id);
  await setActiveGroupId(user.id, group.id);
  revalidatePath("/");
  redirect("/dashboard");
}

export async function switchGroupAction(groupId: string) {
  const user = await requireUser();
  const ok = await setActiveGroupId(user.id, groupId);
  if (!ok) redirect("/dashboard");
  revalidatePath("/");
  redirect("/dashboard");
}
