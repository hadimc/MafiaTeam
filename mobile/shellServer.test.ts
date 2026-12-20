import assert from "node:assert/strict";
import test from "node:test";
import { shellServer } from "./shellServer.mjs";

test("release default is the HTTPS site with cleartext off", () => {
  assert.deepEqual(shellServer(undefined), {
    url: "https://mafia.app.codaze.com",
    cleartext: false,
  });
});

test("the simulator may use localhost over HTTP", () => {
  assert.deepEqual(shellServer("http://localhost:3000"), {
    url: "http://localhost:3000",
    cleartext: true,
  });
  assert.deepEqual(shellServer("http://127.0.0.1:3000/"), {
    url: "http://127.0.0.1:3000",
    cleartext: true,
  });
});

test("any other HTTP host is rejected", () => {
  assert.throws(() => shellServer("http://10.0.0.8:3000"), /HTTPS/);
  assert.throws(() => shellServer("http://mafiabazi.fly.dev"), /HTTPS/);
});
