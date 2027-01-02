import { prisma } from "./db";
import type { SessionUser } from "./auth";
import { isEventNarrator } from "./roster";
import type { AssistantTableContext } from "./assistantKnowledge";
import { zodiacRulesFromConfig, zodiacRulesFromSnapshot } from "./zodiac";

export { snapshotFromScenario, readSnapshot, phaseLabel } from "./scenario";
export type { ScenarioSnapshot } from "./scenario";

const gameWithPlayers = {
  orderBy: { createdAt: "desc" as const },
  take: 1,
  include: {
    players: { include: { user: true }, orderBy: { seatNumber: "asc" as const } },
  },
};

export async function listEvents(groupId: string) {
  return prisma.event.findMany({
    where: { groupId },
    orderBy: { date: "asc" },
    include: {
      narrators: { include: { user: true }, orderBy: { createdAt: "asc" } },
      scenario: true,
      registrations: true,
      games: gameWithPlayers,
    },
  });
}

export async function getFinishedEventRecap(groupId: string, slug: string) {
  return prisma.event.findFirst({
    where: { groupId, slug },
    include: {
      scenario: { select: { name: true, nameEn: true } },
      narrators: true,
      games: {
        orderBy: { createdAt: "desc" as const },
        take: 1,
        include: {
          players: { include: { user: true }, orderBy: { seatNumber: "asc" as const } },
          actions: { where: { reversed: false }, orderBy: { createdAt: "asc" as const } },
          votes: true,
          draws: { orderBy: { drawnAt: "asc" as const } },
        },
      },
    },
  });
}

export async function getEventBySlug(groupId: string, slug: string) {
  return prisma.event.findFirst({
    where: { groupId, slug },
    include: {
      narrators: { include: { user: true }, orderBy: { createdAt: "asc" } },
      scenario: { include: { roles: { orderBy: { nightOrder: "asc" } }, exitCards: true } },
      registrations: {
        include: { user: true },
        orderBy: [{ seatNumber: "asc" }, { registeredAt: "asc" }],
      },
      games: gameWithPlayers,
    },
  });
}

export async function listFinishedGames(groupId: string) {
  return prisma.game.findMany({
    where: {
      status: "finished",
      winningFaction: { not: null },
      event: { groupId },
    },
    include: {
      event: { include: { narrators: true } },
      players: { include: { user: true } },
      actions: {
        where: { reversed: false, actionType: { in: ["faceChange", "saulConvert"] } },
        orderBy: { createdAt: "asc" },
      },
    },
    orderBy: { finishedAt: "desc" },
  });
}

export async function listScenarios(groupId: string) {
  return prisma.scenario.findMany({
    where: { groupId, active: true },
    include: { roles: true },
    orderBy: [{ attendeeCount: "asc" }, { nameEn: "asc" }],
  });
}

export async function listScenariosForEvent(groupId: string, scenarioId?: string | null) {
  const active = await listScenarios(groupId);
  if (!scenarioId || active.some((scenario) => scenario.id === scenarioId)) return active;
  const extra = await prisma.scenario.findFirst({
    where: { id: scenarioId, groupId },
    include: { roles: true },
  });
  return extra ? [...active, extra] : active;
}

export async function listAllScenarios(groupId: string) {
  return prisma.scenario.findMany({
    where: { groupId, active: true },
    include: { roles: true, _count: { select: { events: true } } },
    orderBy: [{ attendeeCount: "asc" }, { nameEn: "asc" }],
  });
}

export async function getScenario(groupId: string, id: string) {
  return prisma.scenario.findFirst({
    where: { id, groupId },
    include: { roles: true, _count: { select: { events: true } } },
  });
}

export async function listUsers(groupId: string) {
  return prisma.user.findMany({
    where: { memberships: { some: { groupId } } },
    include: {
      memberships: { where: { groupId }, take: 1 },
    },
    orderBy: { displayNameEn: "asc" },
  });
}

export type GroupUserRow = Awaited<ReturnType<typeof listUsers>>[number];

export async function listEnabledMembers(groupId: string) {
  return prisma.user.findMany({
    where: { enabled: true, memberships: { some: { groupId } } },
    select: { id: true, username: true, displayName: true, displayNameEn: true },
    orderBy: { displayNameEn: "asc" },
  });
}

export async function listRules(groupId: string) {
  return prisma.houseRule.findMany({
    where: { groupId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
}

function parseScenarioConfig(raw: string) {
  try {
    return JSON.parse(raw || "{}") as Record<string, unknown>;
  } catch {
    return {};
  }
}

/** Current table and scenario Zodiac house rules for the rules assistant. */
export async function loadAssistantTableContext(groupId: string): Promise<AssistantTableContext> {
  const [scenarios, events] = await Promise.all([
    listScenarios(groupId),
    prisma.event.findMany({
      where: { groupId, status: { not: "finished" } },
      orderBy: { date: "desc" },
      include: {
        scenario: true,
        games: { orderBy: { createdAt: "desc" }, take: 1 },
      },
    }),
  ]);
  const currentEvent = events.find((event) => event.status === "in_progress") ?? events[0] ?? null;
  const snapshot = currentEvent?.games[0]?.scenarioSnapshot;
  const currentRules = snapshot
    ? zodiacRulesFromSnapshot(snapshot)
    : currentEvent?.scenario
      ? zodiacRulesFromConfig(parseScenarioConfig(currentEvent.scenario.configuration))
      : null;
  return {
    current:
      currentEvent && currentRules
        ? { label: currentEvent.titleEn || currentEvent.title, rules: currentRules }
        : null,
    scenarios: scenarios.map((scenario) => ({
      name: scenario.name,
      nameEn: scenario.nameEn,
      rules: zodiacRulesFromConfig(parseScenarioConfig(scenario.configuration)),
    })),
  };
}

export function isNarrator(user: { id: string }, event: { narrators: { userId: string }[] }) {
  return isEventNarrator(user.id, event);
}

export { canManageEventScenario } from "./roster";

export async function getGameForNarrator(gameId: string, user: SessionUser) {
  if (!user.activeGroupId) return null;
  const game = await prisma.game.findUnique({
    where: { id: gameId },
    include: {
      event: { include: { narrators: true } },
      players: { include: { user: true }, orderBy: { seatNumber: "asc" } },
      actions: { where: { reversed: false }, orderBy: { createdAt: "asc" } },
      votes: true,
      draws: { orderBy: { drawnAt: "asc" } },
    },
  });
  if (!game || game.event.groupId !== user.activeGroupId) return null;
  if (!user.isGroupAdmin && !isNarrator(user, game.event)) return null;
  return game;
}

export async function getMyGamePlayer(gameId: string, userId: string) {
  return prisma.gamePlayer.findUnique({
    where: { gameId_userId: { gameId, userId } },
    include: { game: { include: { event: true } }, user: true },
  });
}
