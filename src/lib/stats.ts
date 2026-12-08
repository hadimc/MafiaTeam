import type { Faction } from "@/engine";

export type FinishedGameAction = {
  actionType: string;
  targetPlayerId?: string | null;
  metadata?: string | null;
};

export type FinishedGame = {
  winningFaction: string | null;
  event: { narrators: { userId: string }[] };
  players: {
    id: string;
    userId: string;
    faction: string;
    roleKey?: string;
    user: { displayName: string; displayNameEn: string };
  }[];
  /** Role-changing actions (face-off, Saul). Used so face-off leavers keep the side they left with. */
  actions?: FinishedGameAction[];
};

export type SideWins = { citizen: number; mafia: number; independent: number };

export type PlayerRecord = {
  userId: string;
  name: string;
  nameFa: string;
  played: number;
  wins: number;
  winsBySide: SideWins;
};

export type RankingSort = "ratio" | "wins";

const EMPTY_SIDES: SideWins = { citizen: 0, mafia: 0, independent: 0 };

export function winRatio(row: { wins: number; played: number }) {
  return row.played > 0 ? row.wins / row.played : 0;
}

/** Rank by win rate (wins ÷ games played as a player) or by total wins. */
export function sortRankings<T extends { wins: number; played: number; name: string }>(
  rows: T[],
  sort: RankingSort,
) {
  return [...rows].sort((a, b) => {
    if (sort === "wins") {
      if (b.wins !== a.wins) return b.wins - a.wins;
      const aLosses = a.played - a.wins;
      const bLosses = b.played - b.wins;
      if (aLosses !== bLosses) return aLosses - bLosses;
      return a.name.localeCompare(b.name);
    }
    const aRatio = winRatio(a);
    const bRatio = winRatio(b);
    if (bRatio !== aRatio) return bRatio - aRatio;
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (b.played !== a.played) return b.played - a.played;
    return a.name.localeCompare(b.name);
  });
}

function bump(sides: SideWins, faction: string) {
  if (faction === "citizen" || faction === "mafia" || faction === "independent") {
    sides[faction] += 1;
  }
}

function actionMeta(action: { metadata?: string | null }): Record<string, unknown> {
  try {
    const value = JSON.parse(action.metadata || "{}");
    return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

type RoleSnapshot = {
  faction: string;
  roleKey?: string;
  roleName?: string;
  roleNameEn?: string;
};

/**
 * Role/side a player is scored on for wins and results.
 * Someone who leaves and Face-offs keeps the card they had when they left; the card they receive is for after they are out.
 */
export function playedAs(
  playerId: string,
  players: { id: string; faction: string; roleKey?: string; roleName?: string; roleNameEn?: string }[],
  actions: FinishedGameAction[] = [],
): RoleSnapshot {
  const player = players.find((row) => row.id === playerId);
  if (!player) return { faction: "" };

  const face = [...actions].reverse().find((action) => action.actionType === "faceChange");
  if (!face) return player;

  const meta = actionMeta(face);
  const fromId = typeof meta.fromPlayerId === "string" ? meta.fromPlayerId : "";
  const toId =
    typeof meta.toPlayerId === "string" ? meta.toPlayerId : face.targetPlayerId || "";
  if (!fromId || playerId !== fromId) return player;

  const stored = meta.fromRole as RoleSnapshot | undefined;
  if (stored?.faction) return stored;

  // Older logs: undo later Saul converts, then read the living player's card (the leaver's old side).
  const seats = new Map<string, RoleSnapshot>(
    players.map((row) => [
      row.id,
      {
        faction: row.faction,
        roleKey: row.roleKey,
        roleName: row.roleName,
        roleNameEn: row.roleNameEn,
      },
    ]),
  );
  for (const action of [...actions].reverse()) {
    if (action.actionType === "saulConvert" && action.targetPlayerId) {
      const prev = actionMeta(action).prevRole as RoleSnapshot | undefined;
      if (prev?.faction) seats.set(action.targetPlayerId, prev);
      continue;
    }
    if (action.actionType === "faceChange") {
      return seats.get(toId) || player;
    }
  }
  return player;
}

export function scoringFaction(
  playerId: string,
  players: { id: string; faction: string; roleKey?: string; roleName?: string; roleNameEn?: string }[],
  actions: FinishedGameAction[] = [],
) {
  return playedAs(playerId, players, actions).faction;
}

export function computeStats(
  games: FinishedGame[],
  meId: string,
  members: { id: string; displayName: string; displayNameEn: string }[] = [],
) {
  const clubWins: SideWins = { ...EMPTY_SIDES };
  const byUser = new Map<string, PlayerRecord>();

  for (const member of members) {
    byUser.set(member.id, {
      userId: member.id,
      name: member.displayNameEn?.trim() || member.displayName,
      nameFa: member.displayName?.trim() || member.displayNameEn,
      played: 0,
      wins: 0,
      winsBySide: { ...EMPTY_SIDES },
    });
  }

  for (const game of games) {
    const winner = game.winningFaction;
    if (winner) bump(clubWins, winner);
    const narratorSet = new Set(game.event.narrators.map((n) => n.userId));
    const actions = game.actions ?? [];

    for (const player of game.players) {
      if (narratorSet.has(player.userId)) continue;
      const name = player.user.displayNameEn?.trim() || player.user.displayName;
      const row = byUser.get(player.userId) ?? {
        userId: player.userId,
        name,
        nameFa: player.user.displayName?.trim() || name,
        played: 0,
        wins: 0,
        winsBySide: { ...EMPTY_SIDES },
      };
      row.played += 1;
      const side = scoringFaction(player.id, game.players, actions);
      if (winner && side === winner) {
        row.wins += 1;
        bump(row.winsBySide, side);
      }
      byUser.set(player.userId, row);
    }
  }

  const table = sortRankings([...byUser.values()], "ratio");
  const me = byUser.get(meId) ?? {
    userId: meId,
    name: "",
    nameFa: "",
    played: 0,
    wins: 0,
    winsBySide: { ...EMPTY_SIDES },
  };

  return {
    nights: games.length,
    clubWins,
    me,
    table,
  };
}

export function countSides(players: { faction: string }[]): SideWins {
  const sides: SideWins = { ...EMPTY_SIDES };
  for (const player of players) bump(sides, player.faction);
  return sides;
}

export function gameOverview(game: {
  currentDay: number;
  startedAt?: string | Date | null;
  finishedAt?: string | Date | null;
  players: { faction: string; alive: boolean }[];
}) {
  const living = game.players.filter((player) => player.alive);
  return {
    seated: game.players.length,
    living: living.length,
    out: game.players.length - living.length,
    days: game.currentDay,
    livingBySide: countSides(living),
    dealtBySide: countSides(game.players),
  };
}

export function eventLane(status: string): "open" | "live" | "past" {
  if (status === "finished") return "past";
  if (status === "in_progress") return "live";
  return "open";
}

export function eventStatusKey(status: string) {
  if (status === "finished") return "statusFinished" as const;
  if (status === "in_progress") return "inPlay" as const;
  if (status === "roles_assigned") return "rolesDealt" as const;
  if (status === "scenario_finalized") return "scenarioReady" as const;
  return "statusSetup" as const;
}

export function gameHasStarted(status: string) {
  return status === "in_progress" || status === "finished";
}

export function rolesDealt(status: string) {
  return status === "roles_assigned" || gameHasStarted(status);
}

export function isRosterOpen(status: string) {
  return status === "draft" || status === "registration_open" || status === "scenario_pending";
}

export function isJoinable(status: string) {
  return isRosterOpen(status);
}

export function canDeal(status: string) {
  return status === "scenario_finalized";
}

export function canReopenScenario(status: string) {
  return status === "scenario_finalized" || status === "roles_assigned" || status === "in_progress";
}

export function hasFinalizedScenario(status: string) {
  return (
    status === "scenario_finalized" ||
    status === "roles_assigned" ||
    status === "in_progress" ||
    status === "finished"
  );
}

export function asFaction(value: string): Faction | undefined {
  if (value === "citizen" || value === "mafia" || value === "independent") return value;
}
