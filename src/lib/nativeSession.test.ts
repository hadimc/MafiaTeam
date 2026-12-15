import assert from "node:assert/strict";
import test from "node:test";
import { shouldRenewOnLaunch, shouldRenewOnState } from "./nativeSession";

test("only the native app renews on launch", () => {
  assert.equal(shouldRenewOnLaunch(true), true);
  assert.equal(shouldRenewOnLaunch(false), false);
});

test("a native app renews when it becomes active", () => {
  assert.equal(shouldRenewOnState(true, true), true);
  assert.equal(shouldRenewOnState(true, false), false);
  assert.equal(shouldRenewOnState(false, true), false);
});
