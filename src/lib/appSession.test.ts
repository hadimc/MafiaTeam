import assert from "node:assert/strict";
import test from "node:test";
import { decideRefresh } from "./appSession";

const future = new Date("2026-12-16T00:00:00Z");
const now = new Date("2026-12-15T00:00:00Z");

test("a live refresh token rotates", () => {
  assert.equal(
    decideRefresh({ type: "refresh", usedAt: null, expiresAt: future }, now),
    "rotate",
  );
});

test("a spent refresh token is reuse, and an expired one is rejected", () => {
  assert.equal(
    decideRefresh({ type: "refresh", usedAt: now, expiresAt: future }, now),
    "reuse",
  );
  assert.equal(
    decideRefresh({ type: "refresh", usedAt: null, expiresAt: now }, now),
    "reject",
  );
  assert.equal(decideRefresh(null, now), "reject");
  assert.equal(
    decideRefresh({ type: "reset", usedAt: null, expiresAt: future }, now),
    "reject",
  );
});
