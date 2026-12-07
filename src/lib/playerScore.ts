import { NIGHT_ACTION_ROLE, nightDisables, resolveNight, type NightPickAction } from "./stages";
import { DEFAULT_ZODIAC_RULES, type ZodiacRules } from "./zodiac";

/**
 * Player-of-the-game score.
 *
 * Every recorded decision earns `(outcome for the actor's side − average outcome of a random choice)`,
 * weighted by the roles involved and by how early it happened. Night picks are judged by replaying the
 * night through `resolveNight` with every alternative target, so roles added to the night engine are
 * scored without new rules here. Data the narrator does not record yet (ballots, Mayor choices,
 * guess results, exit-card drawers) is scored as soon as it shows up in the log.
 */

export type ScorePlayer = {
  id: string;
  seatNumber: number;
  roleKey: string;
  faction: string;
  alive: boolean;
};

export type ScoreAction = {
  actionType: string;
  dayNumber: number;
  phase?: string | null;
  targetPlayerId?: string | null;
  actorPlayerId?: string | null;
  metadata?: string | null;
};

export type ScoreVote = {
  dayNumber: number;
  voteType: string;
  targetPlayerId: string;
  count: number;
};

export type Credit = {
  playerId: string;
  actionType: string;
  day: number;
  points: number;
  targetPlayerId?: string | null;
};

export type PlayerScore = {
  playerId: string;
  total: number;
  credits: Credit[];
};

export type ScoreInput = {
  players: ScorePlayer[];
  actions: ScoreAction[];
  votes?: ScoreVote[];
  winner: string | null;
  zodiacRules?: ZodiacRules;
  /** Typical total per role across past games; subtracted so every role competes on equal footing. */
  roleBaseline?: Record<string, number>;
};

export const ROLE_WEIGHT: Record<string, number> = {
  villager: 1,
  mafioso: 1,
  godfather: 3,
  zodiac: 3,
  watson: 2,
  leon: 2,
  detective: 2,
  saul: 2,
  lecter: 2,
  matador: 2,
  jack: 2,
  nostradamus: 2,
  kane: 1.5,
  constantine: 1.5,
  mayor: 1.5,
  gunner: 1.5,
};
const DEFAULT_WEIGHT = 1.5;

export const SCORE = {
  play: 1.5,
  info: 0.75,
  guess: 2,
  guessBaseline: 1 / 3,
  gunnerShare: 0.5,
  shieldBreak: 0.3,
  exposed: 0.6,
  win: 1.5,
  alive: 0.5,
  presence: 0.5,
  defense: 0.5,
  threat: 0.25,
  /** How far a losing-side player must outscore the best winner to be player of the game. */
  specialMargin: 4,
};

const SIDES = ["citizen", "mafia", "independent"] as const;
const NIGHT_PHASES = new Set(["night", "intro_night", "night_resolution"]);
const RESOLUTION_TYPES = new Set(["eliminate", "jackOut", "revive", "shieldBreak", "saulConvert", "nightResolved"]);
const EXPLICIT_PICKS = new Set(["sixthSense", "detective", "gunner", "jack", "nostradamus"]);
const REPLAYED_PICKS = new Set(
  [...Object.keys(NIGHT_ACTION_ROLE), "mafiaShot", "handcuffs"].filter((type) => !EXPLICIT_PICKS.has(type)),
);
const THREAT_PICKS = new Set(["mafiaShot", "sixthSense", "matador", "zodiac"]);
const LEFT_TYPES = new Set(["eliminate", "jackOut"]);

type Seat = { id: string; roleKey: string; faction: string; alive: boolean };
type Seats = Map<string, Seat>;
type NightResult = ReturnType<typeof resolveNight>;

function meta(action: { metadata?: string | null }): Record<string, unknown> {
  try {
    const value = JSON.parse(action.metadata || "{}");
    return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function str(value: unknown) {
  return typeof value === "string" && value ? value : undefined;
}

export function roleWeight(roleKey: string) {
  return ROLE_WEIGHT[roleKey] ?? DEFAULT_WEIGHT;
}

function viaNight(action: ScoreAction) {
  return meta(action).via === "night";
}

function isNightPick(action: ScoreAction) {
  if (action.actionType === "handcuffs") return true;
  return Boolean(action.phase && NIGHT_PHASES.has(action.phase)) && !RESOLUTION_TYPES.has(action.actionType);
}

function mean(values: number[]) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function swapRoles(seats: Seats, a?: string, b?: string) {
  const from = a ? seats.get(a) : undefined;
  const to = b ? seats.get(b) : undefined;
  if (!from || !to) return;
  const card = { roleKey: from.roleKey, faction: from.faction };
  from.roleKey = to.roleKey;
  from.faction = to.faction;
  to.roleKey = card.roleKey;
  to.faction = card.faction;
}

/** Roles as dealt, undoing later face changes and Saul conversions recorded in the log. */
export function dealtSeats(players: ScorePlayer[], actions: ScoreAction[]): Seats {
  const seats: Seats = new Map(
    players.map((player) => [player.id, { id: player.id, roleKey: player.roleKey, faction: player.faction, alive: true }]),
  );
  for (const action of [...actions].reverse()) {
    if (action.actionType === "faceChange") {
      const m = meta(action);
      swapRoles(seats, str(m.fromPlayerId), str(m.toPlayerId));
    } else if (action.actionType === "saulConvert" && action.targetPlayerId) {
      const prev = meta(action).prevRole as { roleKey?: string; faction?: string } | undefined;
      const seat = seats.get(action.targetPlayerId);
      if (seat && prev?.roleKey && prev.faction) {
        seat.roleKey = prev.roleKey;
        seat.faction = prev.faction;
      }
    }
  }
  return seats;
}

function applyAction(seats: Seats, action: ScoreAction) {
  const target = action.targetPlayerId ? seats.get(action.targetPlayerId) : undefined;
  if (action.actionType === "faceChange") {
    const m = meta(action);
    swapRoles(seats, str(m.fromPlayerId), str(m.toPlayerId));
  } else if (action.actionType === "saulConvert" && target) {
    target.roleKey = "mafioso";
    target.faction = "mafia";
  } else if (LEFT_TYPES.has(action.actionType) && target) {
    target.alive = false;
  } else if (action.actionType === "revive" && target) {
    target.alive = true;
  }
}

function replay(dealt: Seats, actions: ScoreAction[]) {
  const seats: Seats = new Map([...dealt].map(([id, seat]) => [id, { ...seat }]));
  for (const action of actions) applyAction(seats, action);
  return seats;
}

function living(seats: Seats) {
  return [...seats.values()].filter((seat) => seat.alive);
}

function earliness(seats: Seats) {
  return 0.5 + (0.5 * living(seats).length) / Math.max(1, seats.size);
}

type Delta = Record<(typeof SIDES)[number], number>;

function emptyDelta(): Delta {
  return { citizen: 0, mafia: 0, independent: 0 };
}

function bump(delta: Delta, seat: Seat | undefined, amount: number) {
  if (!seat) return;
  const side = seat.faction as keyof Delta;
  if (side in delta) delta[side] += amount * roleWeight(seat.roleKey);
}

/** Change in strength for `faction` minus the change for everyone else. */
function sideValue(delta: Delta, faction: string) {
  return SIDES.reduce((sum, side) => sum + (side === faction ? delta[side] : -delta[side]), 0);
}

function leaveValue(seats: Seats, playerId: string, faction: string) {
  const delta = emptyDelta();
  bump(delta, seats.get(playerId), -1);
  return sideValue(delta, faction);
}

function nightValue(result: NightResult, seats: Seats, faction: string) {
  const delta = emptyDelta();
  for (const id of result.leaveIds) bump(delta, seats.get(id), -1);
  for (const id of result.returnIds) bump(delta, seats.get(id), 1);
  for (const id of result.shieldBreakIds) bump(delta, seats.get(id), -SCORE.shieldBreak);
  if (result.kaneMafiaMarkId) bump(delta, seats.get(result.kaneMafiaMarkId), -SCORE.exposed);
  if (result.saulConvertId) {
    delta.citizen -= roleWeight("villager");
    delta.mafia += roleWeight("mafioso");
  }
  return sideValue(delta, faction);
}

function holders(seats: Seats, roleKey: string) {
  return living(seats)
    .filter((seat) => seat.roleKey === roleKey)
    .map((seat) => seat.id);
}

function exitCardDrawer(actions: ScoreAction[], day: number, key: string) {
  for (const action of [...actions].reverse()) {
    if (action.actionType !== "exit_card" || action.dayNumber !== day) continue;
    const m = meta(action);
    if (m.key !== key) continue;
    return action.actorPlayerId || str(m.playerId) || action.targetPlayerId || undefined;
  }
  return undefined;
}

function actorsOf(action: ScoreAction, seats: Seats, actions: ScoreAction[]): string[] {
  if (action.actorPlayerId && seats.has(action.actorPlayerId)) return [action.actorPlayerId];
  const m = meta(action);
  const fromMeta = str(m.playerId);
  if (fromMeta && seats.has(fromMeta)) return [fromMeta];
  if (action.actionType === "handcuffs") {
    const drawer = exitCardDrawer(actions, action.dayNumber, "handcuffs");
    return drawer && seats.has(drawer) ? [drawer] : [];
  }
  if (action.actionType === "mafiaShot") {
    const godfather = holders(seats, "godfather");
    return godfather.length ? godfather : living(seats).filter((seat) => seat.faction === "mafia").map((seat) => seat.id);
  }
  if (action.actionType === "mayorCoupon" || action.actionType === "mayorVeto") return holders(seats, "mayor");
  const role = NIGHT_ACTION_ROLE[action.actionType] ?? (action.actionType === "jack" ? "jack" : undefined);
  return role ? holders(seats, role) : [];
}

function targetPool(actionType: string, seats: Seats, actorIds: string[]) {
  const alive = living(seats);
  if (actionType === "constantine") return [...seats.values()].filter((seat) => !seat.alive).map((seat) => seat.id);
  if (actionType === "matador" || actionType === "saul") {
    return alive.filter((seat) => seat.faction !== "mafia").map((seat) => seat.id);
  }
  if (actionType === "watson" || actionType === "lecter" || actionType === "handcuffs") return alive.map((seat) => seat.id);
  return alive.filter((seat) => !actorIds.includes(seat.id)).map((seat) => seat.id);
}

class Ledger {
  readonly byPlayer = new Map<string, Credit[]>();

  constructor(ids: string[]) {
    for (const id of ids) this.byPlayer.set(id, []);
  }

  add(playerIds: string[], credit: Omit<Credit, "playerId">) {
    if (!playerIds.length || !Number.isFinite(credit.points) || Math.abs(credit.points) < 0.01) return;
    const share = credit.points / playerIds.length;
    for (const playerId of playerIds) {
      this.byPlayer.get(playerId)?.push({ ...credit, playerId, points: share });
    }
  }
}

function lastPerType(actions: ScoreAction[]) {
  const last = new Map<string, ScoreAction>();
  for (const action of actions) last.set(action.actionType, action);
  return [...last.values()];
}

function scoreNight(
  night: number,
  dealt: Seats,
  actions: ScoreAction[],
  rules: ZodiacRules,
  ledger: Ledger,
) {
  const before = actions.filter(
    (action) => action.dayNumber < night || (action.dayNumber === night && !(viaNight(action) && RESOLUTION_TYPES.has(action.actionType))),
  );
  const seats = replay(
    dealt,
    before.filter((action) => !(action.dayNumber === night && isNightPick(action))),
  );
  const players = [...seats.values()];
  const picks = lastPerType(
    before.filter((action) => action.dayNumber === night && isNightPick(action) && action.targetPlayerId),
  );
  const resolve = (list: ScoreAction[]) => resolveNight(list as NightPickAction[], players, night, rules);
  const base = resolve(before);
  const early = earliness(seats);
  const disabled = new Set(nightDisables(before as NightPickAction[], players, night).map((item) => item.roleKey));

  for (const pick of picks) {
    const actors = actorsOf(pick, seats, actions);
    const actor = actors.length ? seats.get(actors[0]) : undefined;
    if (!actor) continue;
    const credit = (points: number) =>
      ledger.add(actors, { actionType: pick.actionType, day: night, points, targetPlayerId: pick.targetPlayerId });

    const target = seats.get(pick.targetPlayerId!);
    if (!target) continue;
    if (THREAT_PICKS.has(pick.actionType) && target.faction !== actor.faction) {
      ledger.add([target.id], { actionType: "threat", day: night, points: SCORE.threat, targetPlayerId: actor.id });
    }

    if (REPLAYED_PICKS.has(pick.actionType)) {
      const pool = targetPool(pick.actionType, seats, actors);
      if (!pool.includes(pick.targetPlayerId!)) pool.push(pick.targetPlayerId!);
      const actual = nightValue(base, seats, actor.faction);
      const alternatives = pool.map((targetPlayerId) =>
        nightValue(
          resolve(before.map((action) => (action === pick ? { ...pick, targetPlayerId } : action))),
          seats,
          actor.faction,
        ),
      );
      credit((actual - mean(alternatives)) * early * SCORE.play);
      continue;
    }

    if (pick.actionType === "sixthSense") {
      const result = meta(pick).result;
      if (result !== "correct" && result !== "wrong") continue;
      const roles = new Set(living(seats).filter((seat) => seat.faction !== "mafia").map((seat) => seat.roleKey));
      const odds = 1 / Math.max(1, roles.size);
      const hit = result === "correct" ? 1 : 0;
      credit((hit - odds) * roleWeight(target.roleKey) * early * SCORE.play);
    } else if (pick.actionType === "detective") {
      if (disabled.has(actor.roleKey) || target.roleKey === "godfather") continue;
      const readable = (seat: Seat) => seat.faction === "mafia" && seat.roleKey !== "godfather";
      const pool = living(seats).filter((seat) => seat.id !== actor.id);
      const odds = pool.filter(readable).length / Math.max(1, pool.length);
      const hit = readable(target) ? 1 : 0;
      credit((hit - odds) * (hit ? roleWeight(target.roleKey) : 1) * early * SCORE.info);
    }
  }
}

function scoreJack(dealt: Seats, actions: ScoreAction[], ledger: Ledger) {
  const curses = actions
    .map((action, index) => ({ action, index }))
    .filter(({ action }) => action.actionType === "jack" && action.targetPlayerId);
  curses.forEach(({ action, index }, n) => {
    const end = curses[n + 1]?.index ?? actions.length;
    const seats = replay(dealt, actions.slice(0, index));
    const jacks = actorsOf(action, seats, actions);
    if (!jacks.length) return;
    const period = actions.slice(index + 1, end);
    const leftIds = new Set(
      period.filter((item) => LEFT_TYPES.has(item.actionType) && item.targetPlayerId).map((item) => item.targetPlayerId!),
    );
    const pool = living(seats).filter((seat) => !jacks.includes(seat.id));
    const leftCount = pool.filter((seat) => leftIds.has(seat.id)).length;
    if (!leftCount) return;
    const stayOdds = 1 - leftCount / Math.max(1, pool.length);
    const stayed = leftIds.has(action.targetPlayerId!) ? 0 : 1;
    ledger.add(jacks, {
      actionType: "jack",
      day: action.dayNumber,
      points: (stayed - stayOdds) * roleWeight("jack") * earliness(seats) * SCORE.play,
      targetPlayerId: action.targetPlayerId,
    });
  });
}

function dayEliminated(actions: ScoreAction[], day: number) {
  return new Set(
    actions
      .filter((action) => action.actionType === "eliminate" && action.dayNumber === day && !viaNight(action))
      .map((action) => action.targetPlayerId)
      .filter((id): id is string => Boolean(id)),
  );
}

function scoreDay(dealt: Seats, actions: ScoreAction[], ledger: Ledger) {
  const ballots = actions.filter((action) => action.actionType === "ballot" && action.actorPlayerId && action.targetPlayerId);

  actions.forEach((action, index) => {
    const seats = replay(dealt, actions.slice(0, index));
    const early = earliness(seats);
    const m = meta(action);

    if (action.actionType === "gunnerShot" && m.bulletType === "real" && action.targetPlayerId) {
      const shooter = str(m.holderId);
      const shooterSeat = shooter ? seats.get(shooter) : undefined;
      if (!shooterSeat) return;
      const skill = (faction: string) => {
        const pool = living(seats).filter((seat) => seat.id !== shooterSeat.id);
        return (
          leaveValue(seats, action.targetPlayerId!, faction) -
          mean(pool.map((seat) => leaveValue(seats, seat.id, faction)))
        );
      };
      ledger.add([shooterSeat.id], {
        actionType: "gunnerShot",
        day: action.dayNumber,
        points: skill(shooterSeat.faction) * early * SCORE.play,
        targetPlayerId: action.targetPlayerId,
      });
      const gift = [...actions.slice(0, index)]
        .reverse()
        .find((item) => item.actionType === "gunner" && item.targetPlayerId === shooterSeat.id);
      if (gift) {
        const giftSeats = replay(dealt, actions.slice(0, actions.indexOf(gift)));
        const gunners = actorsOf(gift, giftSeats, actions);
        const gunner = gunners.length ? giftSeats.get(gunners[0]) : undefined;
        if (gunner) {
          ledger.add(gunners, {
            actionType: "gunnerShot",
            day: action.dayNumber,
            points: skill(gunner.faction) * early * SCORE.play * SCORE.gunnerShare,
            targetPlayerId: action.targetPlayerId,
          });
        }
      }
      return;
    }

    if (action.actionType === "mayorCoupon" || action.actionType === "mayorVeto") {
      const choice = m.choice;
      const target = action.targetPlayerId || str(m.targetPlayerId);
      if ((choice !== "force" && choice !== "cancel") || !target) return;
      const mayors = actorsOf(action, seats, actions);
      const mayor = mayors.length ? seats.get(mayors[0]) : undefined;
      if (!mayor) return;
      const value = leaveValue(seats, target, mayor.faction);
      const pool = living(seats).filter((seat) => seat.id !== mayor.id);
      const points =
        choice === "force" ? value - mean(pool.map((seat) => leaveValue(seats, seat.id, mayor.faction))) : -value;
      ledger.add(mayors, { actionType: action.actionType, day: action.dayNumber, points: points * early * SCORE.play, targetPlayerId: target });
      return;
    }

    if (action.actionType === "ballot") {
      if (!action.targetPlayerId || !dayEliminated(actions, action.dayNumber).has(action.targetPlayerId)) return;
      const voter = action.actorPlayerId ? seats.get(action.actorPlayerId) : undefined;
      if (!voter) return;
      const sameTarget = ballots.filter(
        (item) => item.dayNumber === action.dayNumber && item.targetPlayerId === action.targetPlayerId,
      ).length;
      ledger.add([voter.id], {
        actionType: "ballot",
        day: action.dayNumber,
        points: (leaveValue(seats, action.targetPlayerId, voter.faction) / Math.max(1, sameTarget)) * early,
        targetPlayerId: action.targetPlayerId,
      });
      return;
    }

    if ((m.result === "correct" || m.result === "wrong") && action.actionType !== "sixthSense") {
      const actors = actorsOf(action, seats, actions);
      if (!actors.length) return;
      const odds = typeof m.baseline === "number" ? m.baseline : SCORE.guessBaseline;
      const hit = m.result === "correct" ? 1 : 0;
      ledger.add(actors, {
        actionType: action.actionType,
        day: action.dayNumber,
        points: (hit - odds) * SCORE.guess * early,
        targetPlayerId: action.targetPlayerId,
      });
    }
  });
}

function scoreDefense(players: ScorePlayer[], actions: ScoreAction[], votes: ScoreVote[], ledger: Ledger) {
  const byId = new Map(players.map((player) => [player.id, player]));
  const seen = new Set<string>();
  for (const vote of votes) {
    if (vote.voteType !== "defense" || vote.count <= 0) continue;
    const key = `${vote.dayNumber}:${vote.targetPlayerId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (dayEliminated(actions, vote.dayNumber).has(vote.targetPlayerId)) continue;
    const player = byId.get(vote.targetPlayerId);
    if (!player) continue;
    ledger.add([player.id], {
      actionType: "defense",
      day: vote.dayNumber,
      points: SCORE.defense * roleWeight(player.roleKey),
    });
  }
}

function scoreOutcome(players: ScorePlayer[], actions: ScoreAction[], winner: string | null, ledger: Ledger) {
  const lastDay = Math.max(1, ...actions.map((action) => action.dayNumber));
  for (const player of players) {
    if (winner && player.faction === winner) {
      ledger.add([player.id], { actionType: "win", day: lastDay, points: SCORE.win });
    }
    if (player.alive) {
      ledger.add([player.id], { actionType: "alive", day: lastDay, points: SCORE.alive });
    }
    const leftOn = player.alive
      ? lastDay
      : Math.max(
          0,
          ...actions
            .filter((action) => LEFT_TYPES.has(action.actionType) && action.targetPlayerId === player.id)
            .map((action) => action.dayNumber),
        );
    ledger.add([player.id], { actionType: "presence", day: leftOn, points: (SCORE.presence * leftOn) / lastDay });
  }
}

export function scoreGame(input: ScoreInput) {
  const rules = input.zodiacRules ?? DEFAULT_ZODIAC_RULES;
  const actions = input.actions;
  const dealt = dealtSeats(input.players, actions);
  const ledger = new Ledger(input.players.map((player) => player.id));

  const nights = [
    ...new Set(actions.filter((action) => action.dayNumber >= 1 && isNightPick(action)).map((action) => action.dayNumber)),
  ].sort((a, b) => a - b);
  for (const night of nights) scoreNight(night, dealt, actions, rules, ledger);
  scoreJack(dealt, actions, ledger);
  scoreDay(dealt, actions, ledger);
  scoreDefense(input.players, actions, input.votes ?? [], ledger);
  scoreOutcome(input.players, actions, input.winner, ledger);

  const players = new Map<string, PlayerScore>();
  for (const player of input.players) {
    const credits = ledger.byPlayer.get(player.id) ?? [];
    const raw = credits.reduce((sum, credit) => sum + credit.points, 0);
    const total = raw - (input.roleBaseline?.[player.roleKey] ?? 0);
    players.set(player.id, { playerId: player.id, total, credits });
  }

  const seatOf = new Map(input.players.map((player) => [player.id, player]));
  const ranking = [...players.values()].sort((a, b) => {
    if (b.total !== a.total) return b.total - a.total;
    const pa = seatOf.get(a.playerId)!;
    const pb = seatOf.get(b.playerId)!;
    const wa = input.winner && pa.faction === input.winner ? 1 : 0;
    const wb = input.winner && pb.faction === input.winner ? 1 : 0;
    if (wb !== wa) return wb - wa;
    if (pb.alive !== pa.alive) return pb.alive ? 1 : -1;
    return pa.seatNumber - pb.seatNumber;
  });

  return { players, ranking };
}

/** Best player comes from the winning side unless a loser outscored every winner by `SCORE.specialMargin`. */
export function bestPlayer(
  scored: ReturnType<typeof scoreGame>,
  players: { id: string; faction: string }[],
  winner: string | null,
) {
  const factionOf = new Map(players.map((player) => [player.id, player.faction]));
  const ranked = [...scored.ranking].sort((a, b) => b.total - a.total);
  const top = ranked[0];
  if (!top) return null;
  const topWinner = ranked.find((row) => winner && factionOf.get(row.playerId) === winner);
  if (!topWinner || top === topWinner) return { ...top, special: false };
  const special = top.total - topWinner.total >= SCORE.specialMargin;
  return special ? { ...top, special: true } : { ...topWinner, special: false };
}

/** Plays worth showing on the results screen: decisions, not the win / survival bookkeeping. */
export function topPlays(score: PlayerScore | undefined, limit = 3) {
  if (!score) return [];
  return score.credits
    .filter((credit) => !["win", "alive", "presence"].includes(credit.actionType) && credit.points > 0)
    .sort((a, b) => b.points - a.points)
    .slice(0, limit);
}
