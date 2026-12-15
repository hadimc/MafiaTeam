import assert from "node:assert/strict";
import test from "node:test";
import { assertSameGroup, pickActiveGroupId, slugifyGroupName } from "./group";

test("pickActiveGroupId returns null when no memberships", () => {
  assert.equal(pickActiveGroupId([], null), null);
});

test("pickActiveGroupId auto-selects the only membership", () => {
  assert.equal(pickActiveGroupId([{ groupId: "g1" }], null), "g1");
});

test("pickActiveGroupId keeps preferred when still a member", () => {
  assert.equal(
    pickActiveGroupId([{ groupId: "g1" }, { groupId: "g2" }], "g2"),
    "g2",
  );
});

test("pickActiveGroupId falls back when preferred is invalid", () => {
  assert.equal(
    pickActiveGroupId([{ groupId: "g1" }, { groupId: "g2" }], "gone"),
    "g1",
  );
});

test("assertSameGroup compares ids", () => {
  assert.equal(assertSameGroup("a", "a"), true);
  assert.equal(assertSameGroup("a", "b"), false);
});

test("slugifyGroupName builds a url slug", () => {
  assert.equal(slugifyGroupName("Ghahar Mafia"), "ghahar-mafia");
  assert.equal(slugifyGroupName("!!!"), "group");
});
