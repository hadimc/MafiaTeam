import assert from "node:assert/strict";
import test from "node:test";
import type { NightLine } from "./stages";
import { buildSteps, resolveStepIndex } from "./narratorSteps";

function line(map: Record<string, NightLine> = {}) {
  return (role: string): NightLine => map[role] ?? "skip";
}

test("night 1 splits Mafia and Citizen into one step per role still in the script", () => {
  const steps = buildSteps({
    stage: { kind: "night", n: 1 },
    tasks: ["jack", "mafia", "town", "nightEnd"],
    lineFor: line({ jack: "record", lecter: "record", watson: "record", leon: "cover", detective: "record" }),
    faceOffDrawn: false,
  });
  assert.deepEqual(steps, ["jack", "mafia", "lecter", "watson", "leon", "detective", "nightEnd"]);
});

test("a role that left but is not public keeps its step so the table does not learn", () => {
  const steps = buildSteps({
    stage: { kind: "night", n: 2 },
    tasks: ["mafia", "town", "nightEnd"],
    lineFor: line({ matador: "cover", kane: "cover" }),
    faceOffDrawn: false,
  });
  assert.deepEqual(steps, ["mafia", "matador", "kane", "nightEnd"]);
});

test("intro night uses one introduction step per side", () => {
  const steps = buildSteps({
    stage: { kind: "night", n: 0 },
    tasks: ["nostradamus", "zodiac", "mafia", "town"],
    lineFor: line({ watson: "record", lecter: "record" }),
    faceOffDrawn: false,
  });
  assert.deepEqual(steps, ["nostradamus", "zodiac", "mafiaIntro", "townIntro"]);
});

test("Face-off appears only after its exit card was drawn", () => {
  const args = {
    stage: { kind: "night" as const, n: 2 },
    tasks: ["faceChange", "mafia", "nightEnd"],
    lineFor: line(),
  };
  assert.deepEqual(buildSteps({ ...args, faceOffDrawn: false }), ["mafia", "nightEnd"]);
  assert.deepEqual(buildSteps({ ...args, faceOffDrawn: true }), ["faceChange", "mafia", "nightEnd"]);
});

test("day steps follow the day task list", () => {
  const steps = buildSteps({
    stage: { kind: "day", n: 2 },
    tasks: ["nightBrief", "inquiry", "speak", "defenseVote"],
    lineFor: line(),
    faceOffDrawn: false,
  });
  assert.deepEqual(steps, ["nightBrief", "inquiry", "speak", "defenseVote"]);
});

test("the narrator stays on the same step when an earlier step disappears", () => {
  assert.equal(resolveStepIndex(["mafia", "watson", "leon"], "leon", 3), 2);
  assert.equal(resolveStepIndex(["mafia", "leon"], "watson", 1), 1);
  assert.equal(resolveStepIndex(["mafia"], null, 5), 0);
  assert.equal(resolveStepIndex([], "mafia", 0), 0);
});
