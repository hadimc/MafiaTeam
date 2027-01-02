import assert from "node:assert/strict";
import test from "node:test";
import { buildAssistantKnowledge } from "./assistantKnowledge";

test("Zodiac knowledge follows the current table house rules, not the catalog default", () => {
  const text = buildAssistantKnowledge("en", undefined, {
    current: {
      label: "Friday table",
      rules: { mortality: "one_shield", shootNights: "odd", cursedRole: "detective" },
    },
    scenarios: [
      {
        name: "جمعه",
        nameEn: "Friday table",
        rules: { mortality: "one_shield", shootNights: "odd", cursedRole: "detective" },
      },
    ],
  });
  assert.match(text, /one night shield/i);
  assert.match(text, /odd nights/i);
  assert.match(text, /Detective/i);
  assert.doesNotMatch(text, /Misfiring on Dr\. Watson/i);
  assert.doesNotMatch(text, /On even nights \(2, 4/);
});

test("Farsi Zodiac knowledge uses the configured curse, shield, and shot nights", () => {
  const text = buildAssistantKnowledge("fa", undefined, {
    current: {
      label: "میز جمعه",
      rules: { mortality: "no_shield", shootNights: "all", cursedRole: null },
    },
  });
  const zodiac = text.split("### زودیاک")[1]?.split("## کارت‌های خروج")[0] ?? "";
  assert.match(zodiac, /هر شب/);
  assert.match(zodiac, /سپر شب ندارد/);
  assert.match(zodiac, /نقش نفرین‌شده‌ای ندارد/);
  assert.doesNotMatch(zodiac, /دکتر واتسون/);
});
