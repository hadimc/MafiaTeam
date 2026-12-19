import assert from "node:assert/strict";
import test from "node:test";
import { dayTasks } from "./stages";

const day = { kind: "day" as const, n: 2 };

test("the exit lottery stays when more than one defender can tie", () => {
  const keys = dayTasks(day, ["citizen"], null, null, false, true).map((task) => task.key);
  assert.equal(keys.includes("lottery"), true);
});

test("the exit lottery is skipped when the elimination vote is for one person", () => {
  const keys = dayTasks(day, ["citizen"], null, null, false, false).map((task) => task.key);
  assert.equal(keys.includes("lottery"), false);
  assert.equal(keys.includes("elimVote"), true);
  assert.equal(keys.includes("exitCard"), true);
});
