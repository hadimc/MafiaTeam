"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireGroupAdmin } from "@/lib/auth";
import {
  EXIT_CARDS,
  defaultConfig,
  parseRoleQuantities,
  playerCount,
  roleCreates,
} from "@/lib/catalog";

function parseMeta(formData: FormData) {
  const nameFa = String(formData.get("name") ?? "").trim();
  const nameEnRaw = String(formData.get("nameEn") ?? "").trim();
  const name = nameFa || nameEnRaw;
  const nameEn = nameEnRaw || nameFa;
  const description = String(formData.get("notes") ?? "").trim();
  const descriptionEn = String(formData.get("notesEn") ?? "").trim() || description;
  const host = Math.min(1, Math.max(0, Number(formData.get("qty_host")) || 0));
  const assistant = Math.min(1, Math.max(0, Number(formData.get("qty_assistant")) || 0));
  const narratorCount = Math.min(2, Math.max(1, host + assistant || 1));
  const qty = parseRoleQuantities(formData);
  const players = playerCount(qty);
  const attendeeCount = narratorCount + players;
  return { name, nameEn, description, descriptionEn, narratorCount, qty, players, attendeeCount };
}

export async function createScenarioAction(formData: FormData) {
  const admin = await requireGroupAdmin();
  const groupId = admin.activeGroupId!;
  const { name, nameEn, description, descriptionEn, narratorCount, qty, players, attendeeCount } = parseMeta(formData);
  if (!nameEn) return { error: "missing" };
  if (players < 1) return { error: "roles" };
  const exists = await prisma.scenario.findFirst({ where: { groupId, nameEn } });
  if (exists) return { error: "exists" };

  const scenario = await prisma.scenario.create({
    data: {
      groupId,
      name,
      nameEn,
      description,
      descriptionEn,
      attendeeCount,
      narratorCount,
      supportedPlayerCount: players,
      configuration: JSON.stringify(defaultConfig(qty)),
      roles: { create: roleCreates(qty) },
      exitCards: {
        create: EXIT_CARDS.map(([key, name, nameEn, description, descriptionEn]) => ({
          key,
          name,
          nameEn,
          description,
          descriptionEn,
        })),
      },
    },
  });
  revalidatePath("/admin/scenarios");
  return { id: scenario.id };
}

export async function updateScenarioAction(id: string, formData: FormData) {
  const admin = await requireGroupAdmin();
  const groupId = admin.activeGroupId!;
  const existing = await prisma.scenario.findFirst({ where: { id, groupId } });
  if (!existing) return { error: "not_found" };
  const { name, nameEn, description, descriptionEn, narratorCount, qty, players, attendeeCount } = parseMeta(formData);
  if (!nameEn) return { error: "missing" };
  if (players < 1) return { error: "roles" };
  const clash = await prisma.scenario.findFirst({ where: { groupId, nameEn, NOT: { id } } });
  if (clash) return { error: "exists" };

  await prisma.$transaction([
    prisma.role.deleteMany({ where: { scenarioId: id } }),
    prisma.scenario.update({
      where: { id },
      data: {
        name,
        nameEn,
        description,
        descriptionEn,
        attendeeCount,
        narratorCount,
        supportedPlayerCount: players,
        configuration: JSON.stringify(defaultConfig(qty)),
        version: { increment: 1 },
        roles: { create: roleCreates(qty) },
      },
    }),
  ]);
  revalidatePath("/admin/scenarios");
  revalidatePath(`/admin/scenarios/${id}`);
  return { ok: true as const };
}

export async function deleteScenarioAction(id: string) {
  const admin = await requireGroupAdmin();
  const groupId = admin.activeGroupId!;
  const existing = await prisma.scenario.findFirst({ where: { id, groupId } });
  if (!existing) return { error: "not_found" };
  const used = await prisma.event.count({ where: { scenarioId: id, groupId } });
  if (used > 0) return { error: "in_use" };
  await prisma.scenario.delete({ where: { id } });
  revalidatePath("/admin/scenarios");
  return { ok: true };
}
