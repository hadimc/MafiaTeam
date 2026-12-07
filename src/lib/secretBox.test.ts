import assert from "node:assert/strict";
import test from "node:test";
import { openSecret, sealSecret } from "./secretBox";

test("sealed secrets round-trip and never contain the plain text", () => {
  const sealed = sealSecret("sk-test-1234", "session");
  assert.ok(!sealed.includes("sk-test"));
  assert.notEqual(sealed, sealSecret("sk-test-1234", "session"));
  assert.equal(openSecret(sealed, "session"), "sk-test-1234");
});

test("openSecret rejects other secrets, tampering and junk", () => {
  const sealed = sealSecret("sk-test-1234", "session");
  assert.equal(openSecret(sealed, "other"), null);
  const parts = sealed.split(":");
  const flipped = Buffer.from(parts[3], "base64");
  flipped[0] ^= 1;
  assert.equal(openSecret([...parts.slice(0, 3), flipped.toString("base64")].join(":"), "session"), null);
  assert.equal(openSecret("", "session"), null);
  assert.equal(openSecret("sk-plain", "session"), null);
});
