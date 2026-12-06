import assert from "node:assert/strict";
import test from "node:test";
import { suggestEnd } from "./endgame";

function table(citizen: number, mafia: number, independent = 0, out: Partial<Record<string, number>> = {}) {
  const seat = (faction: string, alive: boolean) => ({ faction, alive });
  return [
    ...Array.from({ length: citizen }, () => seat("citizen", true)),
    ...Array.from({ length: mafia }, () => seat("mafia", true)),
    ...Array.from({ length: independent }, () => seat("independent", true)),
    ...Object.entries(out).flatMap(([faction, n]) => Array.from({ length: n ?? 0 }, () => seat(faction, false))),
  ];
}

test("only citizens left: citizens win", () => {
  assert.deepEqual(suggestEnd(table(3, 0, 0, { mafia: 3, independent: 1 })), {
    kind: "win",
    faction: "citizen",
    rule: "townOnly",
    citizen: 3,
    mafia: 0,
  });
});

test("mafia not outnumbered with no independent: mafia wins", () => {
  const even = suggestEnd(table(2, 2));
  assert.ok(even?.kind === "win" && even.faction === "mafia" && even.rule === "mafiaParity");
  const oneEach = suggestEnd(table(1, 1));
  assert.ok(oneEach?.kind === "win" && oneEach.faction === "mafia");
  const more = suggestEnd(table(1, 3));
  assert.ok(more?.kind === "win" && more.faction === "mafia");
});

test("citizens still outnumber mafia: game goes on", () => {
  assert.equal(suggestEnd(table(4, 2)), null);
  assert.equal(suggestEnd(table(3, 1)), null);
});

test("independent with at most one mafia and one citizen: independent wins", () => {
  for (const [c, m, i] of [
    [1, 1, 1],
    [0, 1, 1],
    [1, 0, 1],
    [0, 0, 1],
    [1, 0, 2],
  ]) {
    const result = suggestEnd(table(c, m, i));
    assert.ok(result?.kind === "win" && result.faction === "independent", `${c}/${m}/${i}`);
  }
});

test("two citizens and one third player: chaos", () => {
  assert.deepEqual(suggestEnd(table(2, 1)), { kind: "chaos", third: "mafia" });
  assert.deepEqual(suggestEnd(table(2, 0, 1)), { kind: "chaos", third: "independent" });
});

test("bigger tables with an independent keep playing", () => {
  assert.equal(suggestEnd(table(3, 1, 1)), null);
  assert.equal(suggestEnd(table(2, 1, 1)), null);
  assert.equal(suggestEnd(table(2, 2, 1)), null);
});

test("empty table suggests nothing", () => {
  assert.equal(suggestEnd([]), null);
});
