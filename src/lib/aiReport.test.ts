import assert from "node:assert/strict";
import test from "node:test";
import {
  buildGameReport,
  buildJudgeSystemPrompt,
  cleanGameLog,
  parseJudgeReply,
  type GameReportInput,
  type ReportAction,
  type ReportPlayer,
} from "./aiReport";

function player(id: string, seatNumber: number, roleKey: string, faction: string, alive = true): ReportPlayer {
  return {
    id,
    seatNumber,
    roleKey,
    roleName: roleKey,
    roleNameEn: roleKey[0].toUpperCase() + roleKey.slice(1),
    faction,
    alive,
    user: { displayName: `fa-${id}`, displayNameEn: `Player ${id.toUpperCase()}` },
  };
}

function act(over: Partial<ReportAction> & Pick<ReportAction, "actionType" | "messageEn">): ReportAction {
  return { dayNumber: 1, phase: "day_discussion", message: over.messageEn, ...over };
}

const players = [
  player("a", 1, "godfather", "mafia"),
  player("b", 2, "watson", "citizen", false),
  player("c", 3, "leon", "citizen", false),
  player("d", 4, "villager", "citizen"),
];

function input(actions: ReportAction[]): GameReportInput {
  return {
    title: "Friday Mafia",
    scenarioName: "Godfather",
    winner: "mafia",
    startedAt: "2026-12-07T18:00:00Z",
    finishedAt: "2026-12-07T19:30:00Z",
    roles: [
      { key: "godfather", name: "پدرخوانده", nameEn: "Godfather", faction: "mafia", description: "", descriptionEn: "Leads the Mafia shot.", quantity: 1 },
      { key: "watson", name: "واتسون", nameEn: "Dr. Watson", faction: "citizen", description: "", descriptionEn: "Saves one player\neach night.", quantity: 1 },
      { key: "leon", name: "لئون", nameEn: "Leon", faction: "citizen", description: "", descriptionEn: "Professional.", quantity: 1 },
      { key: "villager", name: "شهروند", nameEn: "Citizen", faction: "citizen", description: "", descriptionEn: "", quantity: 1 },
      { key: "matador", name: "ماتادور", nameEn: "Matador", faction: "mafia", description: "", descriptionEn: "Unused.", quantity: 0 },
    ],
    players,
    actions,
    votes: [
      { dayNumber: 1, voteType: "defense", targetPlayerId: "c", count: 3 },
      { dayNumber: 1, voteType: "defense", targetPlayerId: "d", count: 1 },
      { dayNumber: 1, voteType: "elimination", targetPlayerId: "c", count: 0 },
    ],
    draws: [{ playerId: "c", cardName: "سکوت", cardNameEn: "Silence of the Lambs" }],
  };
}

test("cleanGameLog drops bookkeeping, undone eliminations and repeats", () => {
  const log = cleanGameLog([
    act({ actionType: "stage", messageEn: "Day 1" }),
    act({ actionType: "eliminate", targetPlayerId: "d", messageEn: "Player D left" }),
    act({ actionType: "revive", targetPlayerId: "d", messageEn: "Player D is back" }),
    act({ actionType: "eliminate", targetPlayerId: "c", messageEn: "Player C left" }),
    act({ actionType: "mafiaShot", dayNumber: 1, phase: "night", targetPlayerId: "b", messageEn: "Mafia shot B" }),
    act({ actionType: "mafiaShot", dayNumber: 1, phase: "night", targetPlayerId: "b", messageEn: "Mafia shot B" }),
    act({ actionType: "revive", dayNumber: 2, phase: "night_resolution", targetPlayerId: "c", metadata: '{"via":"night"}', messageEn: "Constantine brought C back" }),
  ]);
  assert.deepEqual(
    log.map((row) => row.messageEn),
    ["Player C left", "Mafia shot B", "Constantine brought C back"],
  );
});

test("buildGameReport lays out setup, players, stages, votes and result", () => {
  const report = buildGameReport(
    input([
      act({ actionType: "deal", dayNumber: 0, phase: "intro_day", messageEn: "Roles dealt" }),
      act({ actionType: "inquiry", dayNumber: 0, phase: "intro_night", targetPlayerId: "a", actorPlayerId: "c", messageEn: "Leon checked A" }),
      act({ actionType: "eliminate", targetPlayerId: "c", messageEn: "Player C was voted out" }),
      act({ actionType: "mafiaShot", phase: "night", targetPlayerId: "b", messageEn: "Mafia shot B" }),
      act({ actionType: "nightResolved", phase: "night_resolution", messageEn: "B left\nnobody saved" }),
      act({ actionType: "eliminate", phase: "night_resolution", targetPlayerId: "b", metadata: '{"via":"night"}', messageEn: "B left" }),
    ]),
  );
  assert.match(report, /Scenario: Godfather/);
  assert.match(report, /Length: 1 day, about 90 minutes/);
  assert.match(report, /- Dr\. Watson \(Citizen\): Saves one player \/ each night\./);
  assert.doesNotMatch(report, /Matador/);
  assert.match(report, /- Seat 3: Player C - Leon \(Citizen\) - left on Day 1/);
  assert.match(report, /- Seat 2: Player B - Watson \(Citizen\) - left on Night 1/);
  assert.match(report, /- Seat 1: Player A - Godfather \(Mafia\) - still in at the end/);
  assert.doesNotMatch(report, /Roles dealt/);
  assert.match(report, /- Leon checked A \[seat 1, by seat 3\]/);
  assert.match(report, /- Night result: B left \/ nobody saved/);
  assert.match(report, /Votes to send to defense: Player C \(seat 3\) 3, Player D \(seat 4\) 1/);
  assert.doesNotMatch(report, /Exit votes/);
  assert.match(report, /Silence of the Lambs - drawn by Player C \(seat 3\)/);
  const order = ["### Introduction night", "### Day 1", "### Night 1"].map((heading) => report.indexOf(heading));
  assert.ok(order.every((at, i) => at > 0 && (i === 0 || at > order[i - 1])), report);
  assert.match(report, /Still in at the end: Player A \(seat 1, Godfather\), Player D \(seat 4, Villager\)/);
});

test("buildGameReport notes a role that changed during the game", () => {
  const changed = [player("a", 1, "mafioso", "mafia"), player("b", 2, "villager", "citizen")];
  const report = buildGameReport({
    ...input([act({ actionType: "saulConvert", phase: "night", targetPlayerId: "a", metadata: '{"prevRole":{"roleKey":"villager","faction":"citizen"}}', messageEn: "Saul converted A" })]),
    players: changed,
  });
  assert.match(report, /Seat 1: Player A - Mafioso \(Mafia\), started as Citizen \(Citizen\)/);
});

test("judge prompt is grounded in the game and asks for JSON", () => {
  const prompt = buildJudgeSystemPrompt(input([]));
  assert.match(prompt, /"Godfather" setup with 4 players: Godfather \(Mafia\), Dr\. Watson \(Citizen\), Leon \(Citizen\), Citizen \(Citizen\)\./);
  assert.match(prompt, /The Mafia side won\./);
  assert.match(prompt, /You are an impartial judge/);
  assert.match(prompt, /## Fairness rules/);
  assert.match(prompt, /\*\*Opportunity cost:\*\* .*Performing an available action does not automatically deserve credit\./);
  assert.match(prompt, /Do not inherently favor any particular role, ability, action, or exit card\./);
  assert.match(prompt, /Consider every player, including eliminated players and players from the losing side\./);
  assert.doesNotMatch(prompt, /Player of the game: /);
  assert.match(prompt, /"seat": <seat number>/);
  assert.doesNotMatch(prompt, /Matador/);
});

test("judge prompt scores only the roles in the game", () => {
  const prompt = buildJudgeSystemPrompt(input([]));
  assert.match(prompt, /\| Role \| Action \| Outcome \| Score \|\n\| --- \| --- \| --- \| --- \|/);
  assert.match(prompt, /\| Leon \| Shoot \| Citizen targeted; Leon eliminated \| -2 \|/);
  assert.match(prompt, /\| Dr\. Watson \| Save \| Citizen successfully saved \| \+1 \|/);
  assert.match(prompt, /\| Mafia \| Shoot \| Citizen eliminated \| \+0\.5 \|/);
  assert.match(prompt, /\| Godfather \| Sixth Sense \| Incorrect role guessed \| -0\.5 \|/);
  assert.match(prompt, /\| Citizen \| Face-off \| Swaps with Mafia \| \+1 \|/);
  for (const absent of ["Detective", "Zodiac", "Jack", "Mayor", "Gun holder", "Beautiful Mind", "Swaps with Independent"]) {
    assert.doesNotMatch(prompt, new RegExp(`\\| ${absent}|${absent} \\|`), absent);
  }
  assert.match(prompt, /## Tiebreakers[\s\S]*6\. Lowest seat number\./);
  assert.match(prompt, /Select the player with the highest total net score, using the tiebreakers/);
});

test("parseJudgeReply reads plain, fenced and reasoning-prefixed JSON", () => {
  assert.deepEqual(parseJudgeReply('{"seat": 4, "name": "Player D", "reason": "Kept the town alive.", "reasonFa": "شهر را زنده نگه داشت."}', players), {
    playerId: "d",
    reason: "Kept the town alive.",
    reasonFa: "شهر را زنده نگه داشت.",
  });
  const fenced = '<think>Seat 2 {maybe}?</think>\nHere you go:\n```json\n{"seat": "1", "name": "x", "reason": "  Led   the shots. "}\n```';
  assert.deepEqual(parseJudgeReply(fenced, players), { playerId: "a", reason: "Led the shots.", reasonFa: null });
});

test("parseJudgeReply falls back to the name, then to a loose seat mention", () => {
  assert.equal(parseJudgeReply('{"seat": 9, "name": "player c", "reason": "r"}', players)?.playerId, "c");
  assert.deepEqual(parseJudgeReply("Seat 2 - Player B saved the right people twice.", players), {
    playerId: "b",
    reason: "Seat 2 - Player B saved the right people twice.",
    reasonFa: null,
  });
  assert.equal(parseJudgeReply("I cannot decide.", players), null);
  assert.equal(parseJudgeReply('{"seat": 12}', players), null);
});
