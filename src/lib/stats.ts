import type { Faction } from "@/engine";

export type FinishedGame = {
  winningFaction: string | null;
  event: { narrators: { userId: string }[] };
  players: {
    userId: string;
    faction: string;
    user: { displayName: string; displayNameEn: string };
  }[];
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
      if (winner && player.faction === winner) {
        row.wins += 1;
        bump(row.winsBySide, player.faction);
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
