import { CATALOG_BY_KEY } from "./catalog";
import { withZodiacRoleCopy, zodiacDescription, zodiacRulesFromConfig, type ZodiacRules } from "./zodiac";
import type { ScenarioConfig } from "@/engine";

type StoredCopy = {
  description?: string | null;
  descriptionEn?: string | null;
};

type TableRules = {
  configuration?: Partial<ScenarioConfig> | string | null;
};

function rulesFromConfigValue(raw: Partial<ScenarioConfig> | string | null | undefined): ZodiacRules {
  if (!raw) return zodiacRulesFromConfig(null);
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw) as Partial<ScenarioConfig> & { configuration?: Partial<ScenarioConfig> };
      return zodiacRulesFromConfig(parsed.configuration ?? parsed);
    } catch {
      return zodiacRulesFromConfig(null);
    }
  }
  return zodiacRulesFromConfig(raw);
}

function rulesFromTable(table?: TableRules | ZodiacRules | null): ZodiacRules | null {
  if (!table) return null;
  if ("mortality" in table && "shootNights" in table) return table;
  return rulesFromConfigValue(table.configuration);
}

/** Text shown on a player or briefing role card. Zodiac follows the moderator's house rules. */
export function roleCardCopy(
  roleKey: string,
  stored: StoredCopy,
  rules: ZodiacRules | null,
  lang: "fa" | "en",
) {
  if (roleKey === "zodiac" && rules) return zodiacDescription(rules, lang);
  const catalog = CATALOG_BY_KEY[roleKey];
  if (lang === "fa") return stored.description || catalog?.description || "";
  return stored.descriptionEn || stored.description || catalog?.descriptionEn || "";
}

export function withTableRoleCopy<T extends { key: string; description: string; descriptionEn: string }>(
  roles: T[],
  table?: TableRules | string | null,
) {
  const rules = typeof table === "string" ? rulesFromConfigValue(table) : rulesFromTable(table ?? null);
  return withZodiacRoleCopy(roles, rules ?? zodiacRulesFromConfig(null));
}
