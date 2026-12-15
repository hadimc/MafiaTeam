import assert from "node:assert/strict";
import test from "node:test";
import { verifyCaptcha } from "./captcha";

test("verifyCaptcha rejects empty token", async () => {
  assert.equal(await verifyCaptcha(""), false);
  assert.equal(await verifyCaptcha("   "), false);
});

test("verifyCaptcha accepts dev-ok when secret unset outside production", async () => {
  const prev = process.env.TURNSTILE_SECRET_KEY;
  delete process.env.TURNSTILE_SECRET_KEY;
  try {
    // NODE_ENV is typically "test" here, which is non-production.
    assert.equal(await verifyCaptcha("dev-ok"), true);
    assert.equal(await verifyCaptcha("nope"), false);
  } finally {
    if (prev === undefined) delete process.env.TURNSTILE_SECRET_KEY;
    else process.env.TURNSTILE_SECRET_KEY = prev;
  }
});
