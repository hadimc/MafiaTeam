import assert from "node:assert/strict";
import test from "node:test";
import { CATALOG_BY_KEY } from "./catalog";
import { roleCardCopy, withTableRoleCopy } from "./roleCard";

const classic = CATALOG_BY_KEY.zodiac;

test("Zodiac card copy follows the table house rules, not the catalog default", () => {
  const copy = roleCardCopy(
    "zodiac",
    { description: classic.description, descriptionEn: classic.descriptionEn },
    { mortality: "no_shield", shootNights: "all", cursedRole: null },
    "en",
  );
  assert.match(copy, /every night/i);
  assert.match(copy, /no night shield/i);
  assert.match(copy, /no cursed role/i);
  assert.doesNotMatch(copy, /even nights/i);
  assert.doesNotMatch(copy, /Dr\. Watson/i);
});

test("other role cards keep the stored description", () => {
  const watson = CATALOG_BY_KEY.watson;
  assert.equal(
    roleCardCopy("watson", { description: watson.description, descriptionEn: watson.descriptionEn }, null, "en"),
    watson.descriptionEn,
  );
});

test("briefing roles rewrite Zodiac from the locked table rules", () => {
  const roles = withTableRoleCopy(
    [
      {
        key: "zodiac",
        description: classic.description,
        descriptionEn: classic.descriptionEn,
        quantity: 1,
      },
    ],
    { configuration: { zodiacMortality: "one_shield", zodiacShootNights: "odd", zodiacCursedRole: "detective" } },
  );
  assert.match(roles[0].descriptionEn, /odd nights/i);
  assert.match(roles[0].descriptionEn, /one night shield/i);
  assert.match(roles[0].descriptionEn, /Detective/i);
});

test("briefing roles rewrite Zodiac from a dealt snapshot", () => {
  const roles = withTableRoleCopy(
    [
      {
        key: "zodiac",
        description: classic.description,
        descriptionEn: classic.descriptionEn,
        quantity: 1,
      },
    ],
    JSON.stringify({
      configuration: { zodiacMortality: "no_shield", zodiacShootNights: "all", zodiacCursedRole: null },
    }),
  );
  assert.match(roles[0].descriptionEn, /every night/i);
  assert.match(roles[0].descriptionEn, /no night shield/i);
});
