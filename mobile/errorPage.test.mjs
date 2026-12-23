import assert from "node:assert/strict";
import test from "node:test";
import { errorPageHtml } from "./errorPage.mjs";

test("retry navigates to the baked server URL", () => {
  const html = errorPageHtml("http://localhost:3000");
  assert.match(html, /Can’t reach Persian Mafia Unlimited/);
  assert.match(html, /window\.location\.assign\("http:\/\/localhost:3000"\)/);
});

test("rejects a non-http URL", () => {
  assert.throws(() => errorPageHtml("javascript:alert(1)"), /http or https/);
});
