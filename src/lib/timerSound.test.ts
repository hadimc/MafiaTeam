import assert from "node:assert/strict";
import test from "node:test";
import { countdownHz, tickHz, timerCue } from "./timerSound";

test("timer stays quiet until the last ten seconds", () => {
  assert.equal(timerCue(60, 59), "none");
  assert.equal(timerCue(11, 11), "none");
});

test("last ten seconds tick, last three snap, zero buzzes", () => {
  assert.equal(timerCue(11, 10), "tick");
  assert.equal(timerCue(5, 4), "tick");
  assert.equal(timerCue(4, 3), "urgent");
  assert.equal(timerCue(2, 1), "urgent");
  assert.equal(timerCue(1, 0), "buzz");
});

test("pitch climbs as time runs out", () => {
  assert.ok(tickHz(4) > tickHz(10));
  assert.ok(countdownHz(2) > countdownHz(3));
  assert.ok(countdownHz(1) > countdownHz(2));
  assert.ok(countdownHz(3) > tickHz(4));
});
