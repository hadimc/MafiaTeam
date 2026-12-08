import assert from "node:assert/strict";
import test from "node:test";
import {
  computeStats,
  playedAs,
  scoringFaction,
  sortRankings,
  winRatio,
  type FinishedGame,
} from "./stats";

test("winRatio is wins divided by games played", () => {
  assert.equal(winRatio({ wins: 2, played: 4 }), 0.5);
  assert.equal(winRatio({ wins: 0, played: 0 }), 0);
});

test("sortRankings defaults to win rate, with wins as a secondary key", () => {
  const rows = [
    { name: "A", wins: 5, played: 10 },
    { name: "B", wins: 3, played: 4 },
    { name: "C", wins: 1, played: 1 },
  ];
  assert.deepEqual(
    sortRankings(rows, "ratio").map((row) => row.name),
    ["C", "B", "A"],
  );
  assert.deepEqual(
    sortRankings(rows, "wins").map((row) => row.name),
    ["A", "B", "C"],
  );
});

test("computeStats skips narrators and ranks by win rate", () => {
  const games: FinishedGame[] = [
    {
      winningFaction: "citizen",
      event: { narrators: [{ userId: "host" }] },
      players: [
        { id: "p-host", userId: "host", faction: "citizen", user: { displayName: "Host", displayNameEn: "Host" } },
        { id: "p-a", userId: "a", faction: "citizen", user: { displayName: "آ", displayNameEn: "A" } },
        { id: "p-b", userId: "b", faction: "mafia", user: { displayName: "ب", displayNameEn: "B" } },
      ],
    },
    {
      winningFaction: "mafia",
      event: { narrators: [{ userId: "host" }] },
      players: [
        { id: "p-a2", userId: "a", faction: "mafia", user: { displayName: "آ", displayNameEn: "A" } },
        { id: "p-b2", userId: "b", faction: "mafia", user: { displayName: "ب", displayNameEn: "B" } },
      ],
    },
  ];
  const { table } = computeStats(games, "a", [
    { id: "a", displayName: "آ", displayNameEn: "A" },
    { id: "b", displayName: "ب", displayNameEn: "B" },
    { id: "host", displayName: "Host", displayNameEn: "Host" },
  ]);
  assert.equal(table.find((row) => row.userId === "host")?.played, 0);
  assert.equal(table[0].userId, "a");
  assert.equal(table[0].wins, 2);
  assert.equal(table[0].played, 2);
  assert.equal(table.find((row) => row.userId === "b")?.wins, 1);
});

test("face-off leaver keeps the side they left with for wins", () => {
  const players = [
    {
      id: "out",
      userId: "out",
      faction: "mafia",
      roleKey: "godfather",
      roleName: "پدرخوانده",
      roleNameEn: "Godfather",
      user: { displayName: "Out", displayNameEn: "Out" },
    },
    {
      id: "in",
      userId: "in",
      faction: "citizen",
      roleKey: "villager",
      roleName: "شهر ساده",
      roleNameEn: "Citizen",
      user: { displayName: "In", displayNameEn: "In" },
    },
  ];
  const withMeta = [
    {
      actionType: "faceChange",
      targetPlayerId: "in",
      metadata: JSON.stringify({
        fromPlayerId: "out",
        toPlayerId: "in",
        fromRole: { faction: "citizen", roleKey: "villager", roleName: "شهر ساده", roleNameEn: "Citizen" },
        toRole: { faction: "mafia", roleKey: "godfather", roleName: "پدرخوانده", roleNameEn: "Godfather" },
      }),
    },
  ];
  assert.equal(scoringFaction("out", players, withMeta), "citizen");
  assert.equal(scoringFaction("in", players, withMeta), "citizen");
  assert.equal(playedAs("out", players, withMeta).roleNameEn, "Citizen");

  // Older logs without fromRole: reconstruct from the living player's current card.
  const legacy = [{ actionType: "faceChange", targetPlayerId: "in", metadata: JSON.stringify({ fromPlayerId: "out", toPlayerId: "in" }) }];
  assert.equal(scoringFaction("out", players, legacy), "citizen");

  const { me } = computeStats(
    [{ winningFaction: "citizen", event: { narrators: [] }, players, actions: withMeta }],
    "out",
  );
  assert.equal(me.wins, 1);
  assert.equal(me.winsBySide.citizen, 1);
  assert.equal(me.winsBySide.mafia, 0);
});
