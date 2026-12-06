import assert from "node:assert/strict";
import test from "node:test";
import { bestPlayer, SCORE, scoreGame, type ScoreAction, type ScorePlayer } from "./playerScore";

function seat(id: string, roleKey: string, faction: string, seatNumber: number, alive = true): ScorePlayer {
  return { id, roleKey, faction, seatNumber, alive };
}

const table = () => [
  seat("gf", "godfather", "mafia", 1),
  seat("mf", "mafioso", "mafia", 2),
  seat("lecter", "lecter", "mafia", 3),
  seat("matador", "matador", "mafia", 4),
  seat("watson", "watson", "citizen", 5),
  seat("leon", "leon", "citizen", 6),
  seat("det", "detective", "citizen", 7),
  seat("kane", "kane", "citizen", 8),
  seat("con", "constantine", "citizen", 9),
  seat("v1", "villager", "citizen", 10),
  seat("v2", "villager", "citizen", 11),
  seat("v3", "villager", "citizen", 12),
];

function night(actionType: string, target: string, day = 1, metadata?: object): ScoreAction {
  return {
    actionType,
    dayNumber: day,
    phase: "night",
    targetPlayerId: target,
    metadata: metadata ? JSON.stringify(metadata) : undefined,
  };
}

function left(target: string, day: number, viaNight = true): ScoreAction {
  return {
    actionType: "eliminate",
    dayNumber: day,
    phase: viaNight ? "night_resolution" : "day_discussion",
    targetPlayerId: target,
    metadata: viaNight ? JSON.stringify({ via: "night" }) : "{}",
  };
}

function points(result: ReturnType<typeof scoreGame>, playerId: string, actionType: string) {
  return result.players
    .get(playerId)!
    .credits.filter((credit) => credit.actionType === actionType)
    .reduce((sum, credit) => sum + credit.points, 0);
}

test("Leon hitting Mafia earns credit, hitting a citizen costs credit", () => {
  const hit = scoreGame({ players: table(), actions: [night("leon", "mf"), left("mf", 1)], winner: "citizen" });
  assert.ok(points(hit, "leon", "leon") > 1);

  const miss = scoreGame({ players: table(), actions: [night("leon", "v1"), left("leon", 1)], winner: "citizen" });
  assert.ok(points(miss, "leon", "leon") < 0);
});

test("an early Leon hit is worth more than the same hit late", () => {
  const players = table();
  const early = scoreGame({ players, actions: [night("leon", "mf"), left("mf", 1)], winner: "citizen" });
  const late = scoreGame({
    players,
    actions: [
      left("v1", 1, false),
      left("v2", 1, false),
      left("v3", 2, false),
      left("kane", 2, false),
      night("leon", "mf", 3),
      left("mf", 3),
    ],
    winner: "citizen",
  });
  assert.ok(points(early, "leon", "leon") > points(late, "leon", "leon"));
});

test("Watson earns credit only for a save that stopped a real shot", () => {
  const useful = scoreGame({
    players: table(),
    actions: [night("mafiaShot", "det"), night("watson", "det")],
    winner: "citizen",
  });
  assert.ok(points(useful, "watson", "watson") > 1);

  const idle = scoreGame({
    players: table(),
    actions: [night("mafiaShot", "det"), night("watson", "v1"), left("det", 1)],
    winner: "citizen",
  });
  assert.ok(points(idle, "watson", "watson") <= 0);
});

test("Godfather gets credit for a shot that removed a key citizen", () => {
  const result = scoreGame({
    players: table(),
    actions: [night("mafiaShot", "det"), left("det", 1)],
    winner: "mafia",
  });
  assert.ok(points(result, "gf", "mafiaShot") > 0);
});

test("Lecter gets credit for saving the player Leon shot", () => {
  const result = scoreGame({
    players: table(),
    actions: [night("lecter", "mf"), night("leon", "mf")],
    winner: "mafia",
  });
  assert.ok(points(result, "lecter", "lecter") > 1);
  const unsaved = scoreGame({ players: table(), actions: [night("leon", "mf"), left("mf", 1)], winner: "citizen" });
  assert.ok(points(result, "leon", "leon") < points(unsaved, "leon", "leon"));
});

test("Matador gets credit for blocking a save that would have landed", () => {
  const result = scoreGame({
    players: table(),
    actions: [night("matador", "watson"), night("mafiaShot", "det"), night("watson", "det"), left("det", 1)],
    winner: "mafia",
  });
  assert.ok(points(result, "matador", "matador") > 1);
});

test("Kane earns the most for sitting with the Godfather", () => {
  const onGodfather = scoreGame({ players: table(), actions: [night("kane", "gf")], winner: "citizen" });
  const onMafioso = scoreGame({ players: table(), actions: [night("kane", "mf")], winner: "citizen" });
  const onCitizen = scoreGame({ players: table(), actions: [night("kane", "v1")], winner: "citizen" });
  assert.ok(points(onGodfather, "kane", "kane") > points(onMafioso, "kane", "kane"));
  assert.ok(points(onMafioso, "kane", "kane") > 0);
  assert.ok(points(onCitizen, "kane", "kane") < 0);
});

test("Detective scores a Mafia find and is not punished for the Godfather's cover", () => {
  const found = scoreGame({ players: table(), actions: [night("detective", "mf")], winner: "citizen" });
  assert.ok(points(found, "det", "detective") > 0);
  const godfather = scoreGame({ players: table(), actions: [night("detective", "gf")], winner: "citizen" });
  assert.equal(points(godfather, "det", "detective"), 0);
});

test("Constantine bringing back a citizen scores, bringing back Mafia costs", () => {
  const players = table();
  const citizen = scoreGame({
    players,
    actions: [left("det", 1, false), left("mf", 1, false), night("constantine", "det", 2)],
    winner: "citizen",
  });
  assert.ok(points(citizen, "con", "constantine") > 0);
  const mafia = scoreGame({
    players,
    actions: [left("det", 1, false), left("mf", 1, false), night("constantine", "mf", 2)],
    winner: "citizen",
  });
  assert.ok(points(mafia, "con", "constantine") < 0);
});

test("Saul scores a purchase on a plain citizen and loses on a power role", () => {
  const base = [left("mf", 1, false)];
  const good = scoreGame({ players: table(), actions: [...base, night("saul", "v1", 2)], winner: "mafia" });
  assert.ok(points(good, "gf", "saul") <= 0);
  const saulTable = table().map((player) => (player.id === "lecter" ? { ...player, roleKey: "saul" } : player));
  const bought = scoreGame({ players: saulTable, actions: [...base, night("saul", "v1", 2)], winner: "mafia" });
  assert.ok(points(bought, "lecter", "saul") > 0);
  const failed = scoreGame({ players: saulTable, actions: [...base, night("saul", "det", 2)], winner: "mafia" });
  assert.ok(points(failed, "lecter", "saul") < 0);
});

test("Godfather sixth sense: correct scores, wrong costs", () => {
  const right = scoreGame({
    players: table(),
    actions: [night("sixthSense", "det", 1, { result: "correct" }), left("det", 1)],
    winner: "mafia",
  });
  assert.ok(points(right, "gf", "sixthSense") > 0);
  const wrong = scoreGame({
    players: table(),
    actions: [night("sixthSense", "det", 1, { result: "wrong" })],
    winner: "mafia",
  });
  assert.ok(points(wrong, "gf", "sixthSense") < 0);
});

test("Jack scores when the cursed player stays while others leave", () => {
  const players = [...table(), seat("jack", "jack", "independent", 13)];
  const kept = scoreGame({
    players,
    actions: [night("jack", "v1"), left("v2", 1), left("v3", 2, false)],
    winner: "independent",
  });
  assert.ok(points(kept, "jack", "jack") > 0);
  const lost = scoreGame({
    players,
    actions: [
      night("jack", "v1"),
      left("v1", 1),
      { actionType: "jackOut", dayNumber: 1, phase: "night_resolution", targetPlayerId: "jack", metadata: '{"via":"night"}' },
    ],
    winner: "citizen",
  });
  assert.ok(points(lost, "jack", "jack") < 0);
});

test("a role swapped by Face-off credits whoever held the role that night", () => {
  const players = table().map((player) =>
    player.id === "v1"
      ? { ...player, roleKey: "watson" }
      : player.id === "watson"
        ? { ...player, roleKey: "villager", alive: false }
        : player,
  );
  const result = scoreGame({
    players,
    actions: [
      left("watson", 1, false),
      {
        actionType: "faceChange",
        dayNumber: 1,
        phase: "day_discussion",
        targetPlayerId: "v1",
        metadata: JSON.stringify({ fromPlayerId: "watson", toPlayerId: "v1" }),
      },
      night("mafiaShot", "det"),
      night("watson", "det"),
    ],
    winner: "citizen",
  });
  assert.ok(points(result, "v1", "watson") > 0);
  assert.equal(points(result, "watson", "watson"), 0);
});

test("Gunner and shooter share credit for a real round on Mafia", () => {
  const players = [...table(), seat("gun", "gunner", "citizen", 13)];
  const result = scoreGame({
    players,
    actions: [
      night("gunner", "v1", 1, { bulletType: "real" }),
      {
        actionType: "gunnerShot",
        dayNumber: 2,
        phase: "day_discussion",
        targetPlayerId: "mf",
        metadata: JSON.stringify({ holderId: "v1", bulletType: "real" }),
      },
      left("mf", 2, false),
    ],
    winner: "citizen",
  });
  assert.ok(points(result, "v1", "gunnerShot") > 0);
  assert.ok(points(result, "gun", "gunnerShot") > 0);
  assert.ok(points(result, "v1", "gunnerShot") > points(result, "gun", "gunnerShot"));
});

test("surviving a defense vote earns credit", () => {
  const result = scoreGame({
    players: table(),
    actions: [],
    votes: [{ dayNumber: 2, voteType: "defense", targetPlayerId: "mf", count: 5 }],
    winner: "citizen",
  });
  assert.ok(points(result, "mf", "defense") > 0);
});

test("per-player ballots credit voters when that data is recorded", () => {
  const ballot = (voter: string, target: string): ScoreAction => ({
    actionType: "ballot",
    dayNumber: 2,
    phase: "day_vote",
    actorPlayerId: voter,
    targetPlayerId: target,
  });
  const result = scoreGame({
    players: table(),
    actions: [ballot("v1", "mf"), ballot("v2", "mf"), ballot("lecter", "v3"), left("mf", 2, false)],
    winner: "citizen",
  });
  assert.ok(points(result, "v1", "ballot") > 0);
  assert.ok(points(result, "v2", "ballot") > 0);
  assert.equal(points(result, "lecter", "ballot"), 0);
});

test("Mayor choices score once the decision is recorded", () => {
  const players = [...table(), seat("mayor", "mayor", "citizen", 13)];
  const forced = scoreGame({
    players,
    actions: [
      {
        actionType: "mayorCoupon",
        dayNumber: 2,
        phase: "day_vote",
        targetPlayerId: "mf",
        metadata: JSON.stringify({ choice: "force" }),
      },
      left("mf", 2, false),
    ],
    winner: "citizen",
  });
  assert.ok(points(forced, "mayor", "mayorCoupon") > 0);

  const cancelled = scoreGame({
    players,
    actions: [
      {
        actionType: "mayorCoupon",
        dayNumber: 2,
        phase: "day_vote",
        targetPlayerId: "det",
        metadata: JSON.stringify({ choice: "cancel" }),
      },
    ],
    winner: "citizen",
  });
  assert.ok(points(cancelled, "mayor", "mayorCoupon") > 0);

  const unrecorded = scoreGame({
    players,
    actions: [{ actionType: "mayorCoupon", dayNumber: 2, phase: "day_vote" }],
    winner: "citizen",
  });
  assert.equal(points(unrecorded, "mayor", "mayorCoupon"), 0);
});

test("any action with a recorded guess result scores its actor", () => {
  const result = scoreGame({
    players: table(),
    actions: [
      {
        actionType: "exit_card",
        dayNumber: 2,
        phase: "day_discussion",
        metadata: JSON.stringify({ key: "mind", playerId: "v2", result: "correct" }),
      },
    ],
    winner: "citizen",
  });
  assert.ok(points(result, "v2", "exit_card") > 0);
});

test("handcuffs credit the player who drew the card, when recorded", () => {
  const result = scoreGame({
    players: table(),
    actions: [
      {
        actionType: "exit_card",
        dayNumber: 1,
        phase: "day_discussion",
        metadata: JSON.stringify({ key: "handcuffs", playerId: "v2" }),
      },
      { actionType: "handcuffs", dayNumber: 1, phase: "day_discussion", targetPlayerId: "gf" },
      night("mafiaShot", "det"),
    ],
    winner: "citizen",
  });
  assert.ok(points(result, "v2", "handcuffs") > 0);
});

test("best player comes from the winning side when the losing side has nothing special", () => {
  const players = table().map((player) => (player.id === "mf" ? { ...player, alive: false } : player));
  const scored = scoreGame({ players, actions: [night("leon", "mf"), left("mf", 1)], winner: "mafia" });
  const best = bestPlayer(scored, players, "mafia");
  assert.equal(players.find((player) => player.id === best?.playerId)?.faction, "mafia");
  assert.equal(best?.special, false);
});

test("a losing-side player takes it only with a far bigger score", () => {
  const players = table();
  const scored = scoreGame({ players, actions: [], winner: "mafia" });
  scored.players.get("leon")!.total = scored.players.get("gf")!.total + SCORE.specialMargin + 0.1;
  const best = bestPlayer(scored, players, "mafia");
  assert.equal(best?.playerId, "leon");
  assert.equal(best?.special, true);

  scored.players.get("leon")!.total = scored.players.get("gf")!.total + SCORE.specialMargin - 0.1;
  assert.notEqual(bestPlayer(scored, players, "mafia")?.playerId, "leon");
});

test("a game-changing play outranks simply being on the winning side", () => {
  const players = table().map((player) =>
    player.id === "leon" || player.id === "gf" ? { ...player, alive: false } : player,
  );
  const result = scoreGame({
    players,
    actions: [night("leon", "gf"), { actionType: "shieldBreak", dayNumber: 1, phase: "night_resolution", targetPlayerId: "gf", metadata: '{"via":"night"}' }, night("leon", "gf", 2), left("gf", 2), left("leon", 3, false)],
    winner: "citizen",
  });
  assert.equal(result.ranking[0]?.playerId, "leon");
});
