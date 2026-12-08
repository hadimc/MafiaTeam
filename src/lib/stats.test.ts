import assert from "node:assert/strict";
import test from "node:test";
import { computeStats, sortRankings, winRatio, type FinishedGame } from "./stats";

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
        { userId: "host", faction: "citizen", user: { displayName: "Host", displayNameEn: "Host" } },
        { userId: "a", faction: "citizen", user: { displayName: "آ", displayNameEn: "A" } },
        { userId: "b", faction: "mafia", user: { displayName: "ب", displayNameEn: "B" } },
      ],
    },
    {
      winningFaction: "mafia",
      event: { narrators: [{ userId: "host" }] },
      players: [
        { userId: "a", faction: "mafia", user: { displayName: "آ", displayNameEn: "A" } },
        { userId: "b", faction: "mafia", user: { displayName: "ب", displayNameEn: "B" } },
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
