import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { nightNoteText } from "./nightNotes";

test("every night-result note has a Farsi version", () => {
  const source = readFileSync(new URL("./stages.ts", import.meta.url), "utf8");
  const start = source.indexOf("export function resolveNight(");
  const end = source.indexOf("function actionAppliedViaNight(");
  const body = source.slice(start, end);
  const notes = [...body.matchAll(/"([A-Z][^"]*\.)"/g)].map((match) => match[1]);
  assert.ok(notes.length > 40);
  const missing = notes.filter((note) => nightNoteText(note, "fa") === note);
  assert.deepEqual(missing, []);
});

test("English notes pass through unchanged", () => {
  assert.equal(nightNoteText("Shield broken. That player stays.", "en"), "Shield broken. That player stays.");
});
