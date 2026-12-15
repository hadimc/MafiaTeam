import assert from "node:assert/strict";
import test from "node:test";
import {
  APP_SESSION_DAYS,
  WEB_SESSION_DAYS,
  planSessionRenew,
  sessionCookieMaxAge,
  sessionCookieSecure,
  sessionExpiresIn,
} from "./sessionLifetime";

test("website session stays 14 days", () => {
  assert.equal(WEB_SESSION_DAYS, 14);
  assert.equal(sessionCookieMaxAge(WEB_SESSION_DAYS), 1_209_600);
  assert.equal(sessionExpiresIn(WEB_SESSION_DAYS), "14d");
});

test("app session is 90 days", () => {
  assert.equal(APP_SESSION_DAYS, 90);
  assert.equal(sessionCookieMaxAge(APP_SESSION_DAYS), 7_776_000);
  assert.equal(sessionExpiresIn(APP_SESSION_DAYS), "90d");
});

test("cookie is secure only in production", () => {
  assert.equal(sessionCookieSecure("production"), true);
  assert.equal(sessionCookieSecure("development"), false);
  assert.equal(sessionCookieSecure("test"), false);
  assert.equal(sessionCookieSecure(undefined), false);
});

test("renew requires a signed-in user and uses the app lifetime", () => {
  assert.deepEqual(planSessionRenew(null), { ok: false, error: "signedOut" });
  assert.deepEqual(planSessionRenew({ id: "user-1" }), { ok: true, days: 90 });
});
