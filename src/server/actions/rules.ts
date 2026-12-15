"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireGroupAdmin } from "@/lib/auth";

function ruleFields(formData: FormData) {
  const title = String(formData.get("title") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  const titleEn = String(formData.get("titleEn") ?? "").trim() || title;
  const bodyEn = String(formData.get("bodyEn") ?? "").trim() || body;
  return { title, titleEn, body, bodyEn };
}

export async function createRuleAction(formData: FormData) {
  const admin = await requireGroupAdmin();
  const groupId = admin.activeGroupId!;
  const fields = ruleFields(formData);
  if (!fields.title || !fields.body) return;
  const last = await prisma.houseRule.findFirst({
    where: { groupId },
    orderBy: { sortOrder: "desc" },
  });
  await prisma.houseRule.create({
    data: { ...fields, groupId, sortOrder: (last?.sortOrder ?? 0) + 1 },
  });
  revalidatePath("/admin/rules");
  revalidatePath("/rules");
}

export async function updateRuleAction(id: string, formData: FormData) {
  const admin = await requireGroupAdmin();
  const groupId = admin.activeGroupId!;
  const fields = ruleFields(formData);
  if (!fields.title || !fields.body) return;
  const existing = await prisma.houseRule.findFirst({ where: { id, groupId } });
  if (!existing) return;
  await prisma.houseRule.update({ where: { id }, data: fields });
  revalidatePath("/admin/rules");
  revalidatePath("/rules");
}

export async function deleteRuleAction(id: string) {
  const admin = await requireGroupAdmin();
  const groupId = admin.activeGroupId!;
  const existing = await prisma.houseRule.findFirst({ where: { id, groupId } });
  if (!existing) return;
  await prisma.houseRule.delete({ where: { id } });
  revalidatePath("/admin/rules");
  revalidatePath("/rules");
}
