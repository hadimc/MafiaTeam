import {
  gunnerAmmo,
  jackCurseRound,
  mafiaLostAMember,
  mafiaMainTonight,
  nightDisables,
  publicPlayerIds,
  roleDisabledOnNight,
  sixthSenseGuess,
  tonightAction,
  tonightTarget,
  type NightLine,
  type Stage,
} from "@/lib/stages";
import type { StepKey } from "@/lib/narratorSteps";
import type { Game, Player } from "./types";

export type Blocked = { player: Player; source: "matador" | "handcuffs" };

export type RoleState = {
  line: NightLine;
  /** Living holder, or the out holder when the role is only covered. */
  holder: Player | undefined;
  living: Player | undefined;
  blocked: Blocked | null;
  spent: boolean;
};

export const PICK_TYPE: Partial<Record<StepKey, string>> = {
  nostradamus: "nostradamus",
  jack: "jack",
  zodiac: "zodiac",
  lecter: "lecter",
  matador: "matador",
  watson: "watson",
  leon: "leon",
  kane: "kane",
  detective: "detective",
  constantine: "constantine",
  gunner: "gunner",
};

export function otherNights(game: Game, type: string) {
  return game.actions.filter((action) => action.actionType === type && action.dayNumber !== game.currentDay);
}

export function blockedFor(game: Game, roleKey: string): Blocked | null {
  const hit = roleDisabledOnNight(game.actions, game.players, game.currentDay, roleKey);
  if (!hit) return null;
  const player = game.players.find((item) => item.id === hit.id);
  return player ? { player, source: hit.source } : null;
}

export function leonShotsUsed(game: Game) {
  return new Set(otherNights(game, "leon").map((action) => action.dayNumber)).size;
}

export function roleState(game: Game, roleKey: string, lineFor: (role: string) => NightLine): RoleState {
  const living = game.players.find((player) => player.roleKey === roleKey && player.alive);
  const holder = living ?? game.players.find((player) => player.roleKey === roleKey);
  let spent = false;
  if (roleKey === "leon") spent = leonShotsUsed(game) >= 2;
  if (roleKey === "kane" || roleKey === "constantine") spent = otherNights(game, roleKey).length > 0;
  if (roleKey === "gunner") {
    const ammo = gunnerAmmo(otherNights(game, "gunner"));
    spent = ammo.fakeLeft === 0 && ammo.realLeft === 0;
  }
  if (roleKey === "jack" && living) {
    spent = game.actions.some((action) => action.actionType === "shown" && action.targetPlayerId === living.id);
  }
  return { line: lineFor(roleKey), holder, living, blocked: blockedFor(game, roleKey), spent };
}

export function mafiaOptions(game: Game) {
  const living = game.players.filter((player) => player.alive);
  const godfatherBlocked = blockedFor(game, "godfather");
  const saulBlocked = blockedFor(game, "saul");
  const saulUsed = otherNights(game, "saul").length > 0;
  const canShot = living.some((player) => player.faction === "mafia") && !godfatherBlocked;
  const canSixth = living.some((player) => player.roleKey === "godfather") && !godfatherBlocked;
  const saulIn = living.some((player) => player.roleKey === "saul");
  const lostMafia = mafiaLostAMember(game.players);
  const canBuy = saulIn && lostMafia && !saulUsed && !saulBlocked;
  return {
    godfatherBlocked,
    saulWaiting: saulIn && !lostMafia && !saulUsed,
    options: [
      ...(canShot ? (["mafiaShot"] as const) : []),
      ...(canSixth ? (["sixthSense"] as const) : []),
      ...(canBuy ? (["saul"] as const) : []),
    ],
  };
}

export type StepStatus = "free" | "todo" | "done";

/** "free": nothing to record. "todo": a pick or "nobody" is still needed. */
export function stepStatus(
  key: StepKey,
  game: Game,
  stage: Stage,
  lineFor: (role: string) => NightLine,
  skipped: boolean,
): StepStatus {
  if (stage.kind === "day") return dayStatus(key, game, skipped);
  const intro = stage.n === 0;
  if (key === "mafia") {
    const { options } = mafiaOptions(game);
    if (options.length === 0) return "free";
    const main = mafiaMainTonight(game.actions, game.currentDay);
    if (main?.actionType === "sixthSense") {
      return sixthSenseGuess(tonightAction(game.actions, game.currentDay, "sixthSense")) ? "done" : "todo";
    }
    if (main) return "done";
    return skipped ? "done" : "todo";
  }
  const type = PICK_TYPE[key];
  if (!type) return "free";
  if (key === "zodiac" && intro) return "free";
  const state = roleState(game, key, lineFor);
  if (state.line !== "record" || !state.living || state.blocked || state.spent) return "free";
  if (key === "jack") {
    const living = game.players.filter((player) => player.alive);
    const curses = jackCurseRound(game.actions, living, game.currentDay);
    if (curses.tonightId) return "done";
    return curses.eligibleIds.some((id) => id !== state.living?.id) ? "todo" : "free";
  }
  if (key === "constantine" && !game.players.some((player) => !player.alive)) return "free";
  if (tonightTarget(game.actions, game.currentDay, type)) return "done";
  return skipped ? "done" : "todo";
}

function dayStatus(key: StepKey, game: Game, skipped: boolean): StepStatus {
  const exit = dayExit(game);
  if (key === "elimVote") return exit.vote ? "done" : "todo";
  if (key === "mayorVeto") return exit.mayor ? "done" : "free";
  if (key === "removePlayers") {
    if (exit.votedOutIds.length || exit.shownJackId || skipped) return "done";
    const proposed = game.players.find((player) => player.id === exit.proposedId);
    return proposed?.alive ? "todo" : "free";
  }
  return "free";
}

/** Picked player for a step, for the step list. */
export function stepPick(key: StepKey, game: Game): Player | undefined {
  const byId = new Map(game.players.map((player) => [player.id, player]));
  if (key === "elimVote" || key === "mayorVeto" || key === "removePlayers") {
    const exit = dayExit(game);
    const id =
      key === "elimVote" ? exit.vote?.targetId : key === "mayorVeto" ? exit.mayor?.targetId : exit.votedOutIds.at(-1);
    return id ? byId.get(id) : undefined;
  }
  if (key === "mafia") {
    const main = mafiaMainTonight(game.actions, game.currentDay) as { targetPlayerId?: string | null } | undefined;
    return main?.targetPlayerId ? byId.get(main.targetPlayerId) : undefined;
  }
  const type = PICK_TYPE[key];
  if (!type) return undefined;
  const id = tonightTarget(game.actions, game.currentDay, type);
  return id ? byId.get(id) : undefined;
}

export function isPublic(game: Game, playerId: string) {
  return publicPlayerIds(game.actions).has(playerId);
}

/** Detective rule: Godfather and independents read negative. */
export function detectiveReadsMafia(player: Player) {
  return player.faction === "mafia" && player.roleKey !== "godfather";
}

const NIGHT_PHASES = new Set(["night", "intro_night", "night_resolution"]);

/** Players removed during today's day phase (can be put back from the removal step). */
export function removedToday(game: Game) {
  const ids = new Set<string>();
  for (const action of game.actions) {
    if (action.dayNumber !== game.currentDay) continue;
    if (NIGHT_PHASES.has(action.phase)) continue;
    if (action.actionType === "eliminate" && action.targetPlayerId) ids.add(action.targetPlayerId);
    if (action.actionType === "revive" && action.targetPlayerId) ids.delete(action.targetPlayerId);
  }
  return ids;
}

function metaOf(action: { metadata?: string | null }): Record<string, unknown> {
  try {
    const value = JSON.parse(action.metadata || "{}");
    return value && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
}

export type DayExit = {
  vote: { result: "out" | "none" | "tie"; targetId: string | null } | null;
  mayor: { choice: "cancel" | "force"; targetId: string | null } | null;
  /** Who should leave by default: the Mayor's pick, else the exit vote. */
  proposedId: string | null;
  votedOutIds: string[];
  shownJackId: string | null;
};

/** Today's exit decisions: exit vote, Mayor coupon, the confirmed leaver, and a shown Jack. */
export function dayExit(game: Game): DayExit {
  let vote: DayExit["vote"] = null;
  let mayor: DayExit["mayor"] = null;
  let shownJackId: string | null = null;
  const out = new Set<string>();
  for (const action of game.actions) {
    if (action.dayNumber !== game.currentDay || NIGHT_PHASES.has(action.phase)) continue;
    const meta = metaOf(action);
    if (action.actionType === "exitVote") {
      const result = meta.result === "tie" ? "tie" : meta.result === "out" && action.targetPlayerId ? "out" : "none";
      vote = { result, targetId: action.targetPlayerId };
    } else if (action.actionType === "mayorCoupon" || action.actionType === "mayorVeto") {
      mayor = { choice: meta.choice === "force" ? "force" : "cancel", targetId: action.targetPlayerId };
    } else if (action.actionType === "shown" && action.targetPlayerId) {
      shownJackId = action.targetPlayerId;
    } else if (action.actionType === "eliminate" && action.targetPlayerId && meta.via === "vote") {
      out.add(action.targetPlayerId);
    } else if (action.actionType === "revive" && action.targetPlayerId) {
      out.delete(action.targetPlayerId);
    }
  }
  const proposedId =
    mayor?.choice === "force"
      ? mayor.targetId
      : mayor?.choice === "cancel"
        ? null
        : vote?.result === "out"
          ? vote.targetId
          : null;
  return { vote, mayor, proposedId, votedOutIds: [...out], shownJackId };
}

/** Picks recorded tonight before the Matador or Handcuffs took that player's ability. */
export function cancelledTonight(game: Game) {
  const disabled = new Map(nightDisables(game.actions, game.players, game.currentDay).map((hit) => [hit.id, hit.source]));
  const found = new Map<string, { fa: string; en: string }>();
  for (const action of game.actions) {
    if (action.actionType !== "cancelled" || action.dayNumber !== game.currentDay) continue;
    const meta = metaOf(action);
    const playerId = typeof meta.playerId === "string" ? meta.playerId : null;
    if (!playerId || disabled.get(playerId) !== meta.source) continue;
    found.set(playerId, {
      fa: typeof meta.fa === "string" ? meta.fa : action.message,
      en: typeof meta.en === "string" ? meta.en : action.messageEn,
    });
  }
  return found;
}
