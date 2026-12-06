import type { Msg } from "./i18n";
import { bestPlayer, scoreGame, topPlays, type ScoreVote } from "./playerScore";
import type { ZodiacRules } from "./zodiac";

export type RecapPlayer = {
  id: string;
  userId: string;
  seatNumber: number;
  roleKey: string;
  roleName: string;
  roleNameEn: string;
  faction: string;
  alive: boolean;
  eliminationReason?: string | null;
  user: { displayName: string; displayNameEn: string };
};

export type RecapAction = {
  actionType: string;
  dayNumber: number;
  phase?: string | null;
  targetPlayerId?: string | null;
  actorPlayerId?: string | null;
  metadata?: string | null;
  messageEn?: string;
  message?: string;
};

export type PotgWhy = "indie_win" | "survived_win" | "named_win" | "winner" | "impact" | "special";

const NAMED = new Set(["villager", "mafioso"]);

export function pickPlayerOfTheGame(
  players: RecapPlayer[],
  winner: string | null,
  actions: RecapAction[] = [],
  extra: { votes?: ScoreVote[]; zodiacRules?: ZodiacRules } = {},
) {
  if (players.length === 0) return null;
  const scored = scoreGame({ players, actions, winner, votes: extra.votes, zodiacRules: extra.zodiacRules });
  const top = bestPlayer(scored, players, winner);
  const player = players.find((item) => item.id === top?.playerId);
  if (!player || !top) return null;
  const plays = topPlays(top);
  let why: PotgWhy;
  if (top.special) why = "special";
  else if (plays.length) why = "impact";
  else if (player.faction === "independent") why = "indie_win";
  else if (player.alive) why = "survived_win";
  else if (!NAMED.has(player.roleKey)) why = "named_win";
  else why = "winner";
  return { player, why, plays, scores: scored.players };
}

const PLAY_LABEL: Record<string, Msg> = {
  mafiaShot: "playMafiaShot",
  sixthSense: "playSixthSense",
  saul: "playSaul",
  lecter: "playLecter",
  matador: "playMatador",
  watson: "playWatson",
  leon: "playLeon",
  kane: "playKane",
  detective: "playDetective",
  constantine: "playConstantine",
  zodiac: "playZodiac",
  handcuffs: "playHandcuffs",
  jack: "playJack",
  gunnerShot: "playGunnerShot",
  mayorCoupon: "playMayor",
  mayorVeto: "playMayor",
  ballot: "playBallot",
  defense: "playDefense",
  threat: "playThreat",
};

export function playLabelKey(actionType: string): Msg {
  return PLAY_LABEL[actionType] ?? "playOther";
}

export function recapTimeline(actions: RecapAction[]) {
  const rows: { day: number; kind: "left" | "returned"; playerId: string; via: string }[] = [];
  for (const action of actions) {
    if (!action.targetPlayerId) continue;
    if (action.actionType === "eliminate" || action.actionType === "jackOut") {
      rows.push({
        day: action.dayNumber,
        kind: "left",
        playerId: action.targetPlayerId,
        via: action.actionType === "jackOut" ? "curse" : action.phase?.includes("night") ? "night" : "day",
      });
    } else if (action.actionType === "revive") {
      rows.push({ day: action.dayNumber, kind: "returned", playerId: action.targetPlayerId, via: "constantine" });
    }
  }
  return rows;
}

export function recapViaKey(via: string) {
  if (via === "night") return "recapViaNight" as const;
  if (via === "day") return "recapViaDay" as const;
  if (via === "curse") return "recapViaCurse" as const;
  return "recapViaConstantine" as const;
}

export function potgWhyKey(why: PotgWhy) {
  if (why === "indie_win") return "potgIndieWin" as const;
  if (why === "survived_win") return "potgSurvivedWin" as const;
  if (why === "named_win") return "potgNamedWin" as const;
  if (why === "winner") return "potgWinner" as const;
  if (why === "special") return "potgSpecial" as const;
  return "potgImpact" as const;
}

export function formatGameDuration(
  startedAt?: string | Date | null,
  finishedAt?: string | Date | null,
  lang: "fa" | "en" = "en",
) {
  if (!startedAt || !finishedAt) return null;
  const start = new Date(startedAt).getTime();
  const end = new Date(finishedAt).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  const mins = Math.round((end - start) / 60000);
  const safe = Math.max(0, mins);
  if (lang === "fa") {
    if (safe < 60) return `${safe} دقیقه`;
    const hours = Math.floor(safe / 60);
    const rest = safe % 60;
    return rest ? `${hours} ساعت و ${rest} دقیقه` : `${hours} ساعت`;
  }
  if (safe < 60) return `${safe} min`;
  const hours = Math.floor(safe / 60);
  const rest = safe % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

export function recapHighlights(actions: RecapAction[]) {
  const interesting = new Set([
    "inquiry",
    "mayorCoupon",
    "mayorVeto",
    "faceChange",
    "saulConvert",
    "shieldBreak",
    "exit_card",
    "gunnerShot",
  ]);
  return actions.filter((action) => interesting.has(action.actionType));
}
