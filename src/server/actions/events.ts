"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { getSessionUser, requireAdmin, requireUser } from "@/lib/auth";
import { parseConfig } from "@/engine";
import { getEventBySlug, canManageEventScenario, isNarrator } from "@/lib/queries";
import { MAX_NARRATORS } from "@/lib/roster";
import { isRosterOpen, canDeal, canReopenScenario } from "@/lib/stats";
import {
  EXIT_CARDS,
  defaultConfig,
  parseRoleQuantities,
  playerCount,
  roleCreates,
} from "@/lib/catalog";
import { parseZodiacForm, withZodiacRoleCopy, zodiacConfigFields } from "@/lib/zodiac";
import { peelScenarioLabel } from "@/lib/briefing";
import { parseEventDateInput } from "@/lib/eventDate";

function slugify(input: string) {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 48) || `event-${Date.now()}`;
}

function touchEvent(slug: string) {
  revalidatePath(`/events/${slug}`);
  revalidatePath(`/events/${slug}/players`);
  revalidatePath(`/events/${slug}/briefing`);
  revalidatePath(`/events/${slug}/results`);
  revalidatePath("/dashboard");
}

/** Loads an event only if it belongs to the caller's active Group. */
async function eventWithNarrators(eventId: string) {
  const user = await getSessionUser();
  if (!user?.activeGroupId) return null;
  return prisma.event.findFirst({
    where: { id: eventId, groupId: user.activeGroupId },
    include: { narrators: true },
  });
}

function rosterUnlocked(event: { status: string; narrators: { userId: string }[] }) {
  return isRosterOpen(event.status) || (event.narrators.length === 0 && event.status === "scenario_finalized");
}

function canEditSeats(status: string) {
  return isRosterOpen(status) || canDeal(status);
}

/** Keep player seat numbers contiguous 1..N; narrators get no seat. */
async function renumberPlayerSeats(eventId: string) {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: {
      narrators: true,
      registrations: { orderBy: [{ registeredAt: "asc" }] },
    },
  });
  if (!event) return;
  const narratorSet = new Set(event.narrators.map((row) => row.userId));
  const players = event.registrations.filter((row) => !narratorSet.has(row.userId));
  const sorted = [...players].sort((a, b) => {
    if (a.seatNumber != null && b.seatNumber != null) return a.seatNumber - b.seatNumber;
    if (a.seatNumber != null) return -1;
    if (b.seatNumber != null) return 1;
    return a.registeredAt.getTime() - b.registeredAt.getTime();
  });
  await prisma.$transaction([
    ...sorted.map((row, index) =>
      prisma.eventRegistration.update({
        where: { id: row.id },
        data: { seatNumber: index + 1 },
      }),
    ),
    prisma.eventRegistration.updateMany({
      where: { eventId, userId: { in: [...narratorSet] } },
      data: { seatNumber: null },
    }),
  ]);
}

function canManageRoster(
  actor: { id: string; isGroupAdmin: boolean },
  event: { createdById: string; narrators: { userId: string }[] },
) {
  return actor.isGroupAdmin || event.createdById === actor.id || isNarrator(actor, event);
}

export async function joinEventAction(eventId: string) {
  const user = await requireUser();
  const event = await eventWithNarrators(eventId);
  if (!event) return { error: "not_found" };
  if (!rosterUnlocked(event)) return { error: "closed" };

  const existing = await prisma.eventRegistration.findUnique({
    where: { eventId_userId: { eventId, userId: user.id } },
  });
  if (!existing) {
    await prisma.eventRegistration.create({ data: { eventId, userId: user.id } });
  }
  await renumberPlayerSeats(eventId);
  touchEvent(event.slug);
  return { ok: true as const };
}

export async function addPlayerToEventAction(eventId: string, userId: string) {
  await requireAdmin();
  const event = await eventWithNarrators(eventId);
  if (!event) return { error: "not_found" };
  if (!rosterUnlocked(event)) return { error: "closed" };

  const member = await prisma.user.findUnique({ where: { id: userId } });
  if (!member || !member.enabled) return { error: "not_found" };

  const existing = await prisma.eventRegistration.findUnique({
    where: { eventId_userId: { eventId, userId } },
  });
  if (!existing) {
    await prisma.eventRegistration.create({ data: { eventId, userId } });
  }
  await renumberPlayerSeats(eventId);
  touchEvent(event.slug);
  return { ok: true as const };
}

export async function removePlayerFromEventAction(eventId: string, userId: string) {
  await requireAdmin();
  const event = await eventWithNarrators(eventId);
  if (!event) return { error: "not_found" };
  if (!rosterUnlocked(event)) return { error: "closed" };

  await prisma.eventNarrator.deleteMany({ where: { eventId, userId } });
  await prisma.eventRegistration.deleteMany({ where: { eventId, userId } });
  await renumberPlayerSeats(eventId);
  touchEvent(event.slug);
  return { ok: true as const };
}

export async function leaveEventAction(eventId: string) {
  const user = await requireUser();
  const event = await eventWithNarrators(eventId);
  if (!event) return { error: "not_found" };
  if (!rosterUnlocked(event)) return { error: "closed" };

  const existing = await prisma.eventRegistration.findUnique({
    where: { eventId_userId: { eventId, userId: user.id } },
  });
  if (existing) {
    await prisma.eventNarrator.deleteMany({ where: { eventId, userId: user.id } });
    await prisma.eventRegistration.delete({ where: { id: existing.id } });
  }
  await renumberPlayerSeats(eventId);
  touchEvent(event.slug);
  return { ok: true as const };
}

export async function rsvpAction(eventId: string) {
  const event = await eventWithNarrators(eventId);
  if (!event) return { error: "not_found" };
  if (!rosterUnlocked(event)) return { error: "closed" };
  const user = await requireUser();
  const existing = await prisma.eventRegistration.findUnique({
    where: { eventId_userId: { eventId, userId: user.id } },
  });
  if (existing) return leaveEventAction(eventId);
  return joinEventAction(eventId);
}

export async function switchSeatAction(eventId: string) {
  const user = await requireUser();
  const event = await eventWithNarrators(eventId);
  if (!event) return { error: "not_found" };
  if (!rosterUnlocked(event)) return { error: "locked" };

  const registered = await prisma.eventRegistration.findUnique({
    where: { eventId_userId: { eventId, userId: user.id } },
  });
  if (!registered) return { error: "not_registered" };

  const already = event.narrators.some((n) => n.userId === user.id);
  if (already) {
    await prisma.eventNarrator.delete({ where: { eventId_userId: { eventId, userId: user.id } } });
    await prisma.eventRegistration.update({
      where: { id: registered.id },
      data: { narratorVolunteer: false },
    });
  } else {
    if (event.narrators.length >= MAX_NARRATORS) return { error: "max" };
    await prisma.eventNarrator.create({ data: { eventId, userId: user.id } });
    await prisma.eventRegistration.update({
      where: { id: registered.id },
      data: { narratorVolunteer: true },
    });
  }
  await renumberPlayerSeats(eventId);
  touchEvent(event.slug);
}

export async function volunteerNarratorAction(eventId: string) {
  return switchSeatAction(eventId);
}

/** Save the moderator's table order before dealing roles. */
export async function reorderSeatsAction(eventId: string, orderedUserIds: string[]) {
  const user = await requireUser();
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: { narrators: true, registrations: true },
  });
  if (!event || !canManageEventScenario(user, event)) return { error: "forbidden" as const };
  if (!canEditSeats(event.status)) return { error: "locked" as const };

  const narratorSet = new Set(event.narrators.map((row) => row.userId));
  const playerIds = new Set(
    event.registrations.filter((row) => !narratorSet.has(row.userId)).map((row) => row.userId),
  );
  if (orderedUserIds.length !== playerIds.size || orderedUserIds.some((id) => !playerIds.has(id))) {
    return { error: "count" as const };
  }

  await prisma.$transaction(
    orderedUserIds.map((userId, index) =>
      prisma.eventRegistration.update({
        where: { eventId_userId: { eventId, userId } },
        data: { seatNumber: index + 1 },
      }),
    ),
  );
  touchEvent(event.slug);
  return { ok: true as const };
}

export async function assignNarratorAction(eventId: string, userId: string) {
  const actor = await requireUser();
  const event = await eventWithNarrators(eventId);
  if (!event) return { error: "not_found" };
  if (!rosterUnlocked(event)) return { error: "locked" };
  if (!canManageRoster(actor, event) && actor.id !== userId) return { error: "forbidden" };

  const registered = await prisma.eventRegistration.findUnique({
    where: { eventId_userId: { eventId, userId } },
  });
  if (!registered) return { error: "not_registered" };

  const already = event.narrators.some((n) => n.userId === userId);
  if (already) {
    await prisma.eventNarrator.delete({ where: { eventId_userId: { eventId, userId } } });
    await prisma.eventRegistration.update({
      where: { id: registered.id },
      data: { narratorVolunteer: false },
    });
  } else {
    if (event.narrators.length >= MAX_NARRATORS) return { error: "max" };
    await prisma.eventNarrator.create({ data: { eventId, userId } });
    await prisma.eventRegistration.update({
      where: { id: registered.id },
      data: { narratorVolunteer: true },
    });
  }
  await renumberPlayerSeats(eventId);
  touchEvent(event.slug);
}

export async function reopenScenarioAction(eventId: string) {
  const user = await requireUser();
  const event = await eventWithNarrators(eventId);
  if (!event || !canManageEventScenario(user, event)) return { error: "forbidden" };
  if (!canReopenScenario(event.status)) return { error: "locked" };

  await prisma.$transaction([
    prisma.game.deleteMany({ where: { eventId: event.id } }),
    prisma.event.update({
      where: { id: event.id },
      data: { status: "scenario_pending" },
    }),
  ]);
  touchEvent(event.slug);
  return { ok: true as const };
}

export async function selectScenarioAction(eventId: string, scenarioId: string) {
  const user = await requireUser();
  const event = await eventWithNarrators(eventId);
  if (!event || !canManageEventScenario(user, event)) return { error: "forbidden" };
  if (!rosterUnlocked(event)) return { error: "locked" };

  await prisma.event.update({
    where: { id: eventId },
    data: {
      scenarioId,
      status: event.status === "registration_open" || event.status === "draft" ? "scenario_pending" : event.status,
    },
  });
  touchEvent(event.slug);
}

export async function finalizeScenarioAction(eventId: string, formData: FormData) {
  const user = await requireUser();
  if (!user.activeGroupId) return { error: "forbidden" };
  const event = await prisma.event.findFirst({
    where: { id: eventId, groupId: user.activeGroupId },
    include: { narrators: true, registrations: true, scenario: true },
  });
  if (!event || !canManageEventScenario(user, event)) return { error: "forbidden" };
  if (event.narrators.length < 1) return { error: "incomplete" };
  if (!rosterUnlocked(event)) return { error: "locked" };

  const scenarioId = String(formData.get("scenarioId") || event.scenarioId || "");
  const base = await prisma.scenario.findFirst({
    where: { id: scenarioId, groupId: user.activeGroupId },
    include: { exitCards: true },
  });
  if (!base) return { error: "incomplete" };

  const qty = parseRoleQuantities(formData);
  const zodiac = parseZodiacForm(formData);
  const configuration = JSON.stringify({ ...defaultConfig(qty), ...zodiacConfigFields(zodiac) });
  const roles = withZodiacRoleCopy(roleCreates(qty), zodiac);
  const players = playerCount(qty);
  const seated = event.registrations.length - event.narrators.length;
  if (players !== seated) return { error: "count", expected: seated, actual: players };

  const attendees = event.narrators.length + seated;
  const tableFa =
    peelScenarioLabel(base.name, event.slug, [event.title, event.titleEn]) || base.name;
  const tableEn =
    peelScenarioLabel(base.nameEn, event.slug, [event.titleEn, event.title]) || base.nameEn;
  const nameFa = tableFa.slice(0, 90);
  const uniqueNameEn = `${tableEn} · ${event.slug}`.slice(0, 90);
  const exitCards =
    base.exitCards.length > 0
      ? base.exitCards.map(({ key, name, nameEn, description, descriptionEn }) => ({
          key,
          name,
          nameEn,
          description,
          descriptionEn,
        }))
      : EXIT_CARDS.map(([key, name, nameEn, description, descriptionEn]) => ({
          key,
          name,
          nameEn,
          description,
          descriptionEn,
        }));

  // Prefer the night-specific clone for this event (same unique nameEn) so deal→reset→finalize
  // does not hit Scenario_nameEn_key when the moderator re-picks a catalog table.
  const nightClone =
    (await prisma.scenario.findFirst({
      where: { groupId: user.activeGroupId, nameEn: uniqueNameEn },
    })) ?? (event.scenario && !event.scenario.active ? event.scenario : null);

  try {
    if (nightClone && !nightClone.active) {
      await prisma.$transaction([
        prisma.game.deleteMany({ where: { eventId } }),
        prisma.role.deleteMany({ where: { scenarioId: nightClone.id } }),
        prisma.scenario.update({
          where: { id: nightClone.id },
          data: {
            name: nameFa,
            nameEn: uniqueNameEn,
            attendeeCount: attendees,
            narratorCount: event.narrators.length,
            supportedPlayerCount: players,
            configuration,
            version: { increment: 1 },
            roles: { create: roles },
          },
        }),
        prisma.event.update({
          where: { id: eventId },
          data: { scenarioId: nightClone.id, status: "scenario_finalized" },
        }),
      ]);
    } else {
      const clone = await prisma.scenario.create({
        data: {
          groupId: user.activeGroupId,
          name: nameFa,
          nameEn: uniqueNameEn,
          description: base.description,
          descriptionEn: base.descriptionEn,
          attendeeCount: attendees,
          narratorCount: event.narrators.length,
          supportedPlayerCount: players,
          configuration,
          active: false,
          roles: { create: roles },
          exitCards: { create: exitCards },
        },
      });
      await prisma.$transaction([
        prisma.game.deleteMany({ where: { eventId } }),
        prisma.event.update({
          where: { id: eventId },
          data: { scenarioId: clone.id, status: "scenario_finalized" },
        }),
      ]);
    }
  } catch {
    return { error: "save" as const };
  }
  await renumberPlayerSeats(eventId);
  touchEvent(event.slug);
  return { ok: true as const };
}

export async function setZodiacRulesAction(eventId: string, formData: FormData) {
  const user = await requireUser();
  if (!user.activeGroupId) return { error: "forbidden" };
  const event = await prisma.event.findFirst({
    where: { id: eventId, groupId: user.activeGroupId },
    include: { narrators: true, scenario: { include: { roles: true } } },
  });
  if (!event || !canManageEventScenario(user, event)) return { error: "forbidden" };
  if (event.status !== "scenario_finalized" || !event.scenario) return { error: "locked" };

  const rules = parseZodiacForm(formData);
  const configuration = JSON.stringify({
    ...parseConfig(event.scenario.configuration),
    ...zodiacConfigFields(rules),
  });
  const copy = withZodiacRoleCopy(
    event.scenario.roles.map((role) => ({
      key: role.key,
      description: role.description,
      descriptionEn: role.descriptionEn,
    })),
    rules,
  );
  await prisma.$transaction([
    prisma.scenario.update({
      where: { id: event.scenario.id },
      data: { configuration, version: { increment: 1 } },
    }),
    ...copy
      .filter((role) => role.key === "zodiac")
      .map((role) =>
        prisma.role.updateMany({
          where: { scenarioId: event.scenario!.id, key: "zodiac" },
          data: { description: role.description, descriptionEn: role.descriptionEn },
        }),
      ),
  ]);
  touchEvent(event.slug);
  return { ok: true as const };
}

export async function createEventAction(formData: FormData) {
  const admin = await requireAdmin();
  const groupId = admin.activeGroupId!;
  const titleEn = String(formData.get("title") ?? "").trim();
  const title = titleEn;
  const locationEn = String(formData.get("location") ?? "").trim();
  const location = locationEn;
  const dateRaw = String(formData.get("date") ?? "");
  const tzOffset = Number(formData.get("tzOffset"));
  const date = parseEventDateInput(dateRaw, tzOffset);
  if (!title || !date) return { error: "missing" };

  const slugBase = slugify(String(formData.get("slug") ?? titleEn));
  let slug = slugBase;
  let n = 1;
  while (await prisma.event.findFirst({ where: { groupId, slug } })) {
    slug = `${slugBase}-${++n}`;
  }

  const showHints = formData.get("showHints") === "on";

  const event = await prisma.event.create({
    data: {
      groupId,
      slug,
      title,
      titleEn,
      location,
      locationEn,
      date,
      createdById: admin.id,
      status: "registration_open",
      showHints,
    },
  });
  revalidatePath("/dashboard");
  revalidatePath("/admin");
  revalidatePath("/admin/events");
  return { slug: event.slug };
}

export async function setEventShowHintsAction(eventId: string, showHints: boolean) {
  const admin = await requireAdmin();
  const event = await prisma.event.findFirst({
    where: { id: eventId, groupId: admin.activeGroupId! },
  });
  if (!event) return { error: "not_found" as const };
  const updated = await prisma.event.update({ where: { id: event.id }, data: { showHints } });
  revalidatePath("/admin");
  revalidatePath("/admin/events");
  revalidatePath(`/events/${updated.slug}`);
  revalidatePath("/dashboard");
  return { ok: true as const, showHints: updated.showHints };
}

export async function deleteEventAction(eventId: string) {
  const admin = await requireAdmin();
  const event = await prisma.event.findFirst({
    where: { id: eventId, groupId: admin.activeGroupId! },
  });
  if (!event) return { error: "not_found" };

  await prisma.event.delete({ where: { id: event.id } });
  revalidatePath("/dashboard");
  revalidatePath("/past");
  revalidatePath("/admin");
  revalidatePath("/admin/events");
  revalidatePath(`/events/${event.slug}`);
  return { ok: true as const };
}

export async function loadEvent(slug: string) {
  const user = await getSessionUser();
  if (!user?.activeGroupId) return null;
  return getEventBySlug(user.activeGroupId, slug);
}
