import assert from "node:assert/strict";
import test from "node:test";
import {
  APP_COOKIE_HOURS,
  APP_SESSION_DAYS,
  WEB_SESSION_DAYS,
  planAppCookie,
  sessionCookieMaxAge,
  sessionCookieMaxAgeHours,
  sessionCookieSecure,
  sessionExpiresIn,
} from "./sessionLifetime";

test("website session stays 14 days", () => {
  assert.equal(WEB_SESSION_DAYS, 14);
  assert.equal(sessionCookieMaxAge(WEB_SESSION_DAYS), 1_209_600);
  assert.equal(sessionExpiresIn(WEB_SESSION_DAYS), "14d");
});

test("the phone keeps a 90-day refresh token and a 12-hour web cookie", () => {
  assert.equal(APP_SESSION_DAYS, 90);
  assert.equal(sessionCookieMaxAge(APP_SESSION_DAYS), 7_776_000);
  assert.equal(sessionExpiresIn(APP_SESSION_DAYS), "90d");
  assert.equal(APP_COOKIE_HOURS, 12);
  assert.equal(sessionCookieMaxAgeHours(APP_COOKIE_HOURS), 43_200);
});

test("cookie is secure only in production", () => {
  assert.equal(sessionCookieSecure("production"), true);
  assert.equal(sessionCookieSecure("development"), false);
  assert.equal(sessionCookieSecure("test"), false);
  assert.equal(sessionCookieSecure(undefined), false);
});

test("the web view cookie requires a signed-in user and stays short", () => {
  assert.deepEqual(planAppCookie(null), { ok: false, error: "signedOut" });
  assert.deepEqual(planAppCookie({ id: "user-1" }), { ok: true, hours: 12 });
});
