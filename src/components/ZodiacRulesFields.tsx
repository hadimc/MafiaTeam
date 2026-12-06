"use client";

import { DEALABLE_ROLES } from "@/lib/catalog";
import { Field, fieldClass } from "@/components/ui";
import { useLang } from "@/lib/lang";
import type { ZodiacRules } from "@/lib/zodiac";

export function ZodiacRulesFields({
  qty,
  value,
  onChange,
}: {
  qty: Record<string, number>;
  value: ZodiacRules;
  onChange: (next: ZodiacRules) => void;
}) {
  const { t, pick } = useLang();
  if ((qty.zodiac ?? 0) < 1) return null;
  const cursedChoices = DEALABLE_ROLES.filter((role) => role.key !== "zodiac");
  return (
    <div className="space-y-3 rounded-2xl border border-line bg-bg-elev px-4 py-3.5">
      <div>
        <h3 className="font-bold">{t("zodiacRules")}</h3>
        <p className="text-sm text-muted">{t("zodiacRulesHint")}</p>
      </div>
      <Field label={t("zodiacMortality")}>
        <select
          className={fieldClass}
          name="zodiacMortality"
          value={value.mortality}
          onChange={(e) => onChange({ ...value, mortality: e.target.value as ZodiacRules["mortality"] })}
        >
          <option value="immortal">{t("zodiacImmortal")}</option>
          <option value="one_shield">{t("zodiacOneShield")}</option>
          <option value="no_shield">{t("zodiacNoShield")}</option>
        </select>
      </Field>
      <Field label={t("zodiacShootNights")}>
        <select
          className={fieldClass}
          name="zodiacShootNights"
          value={value.shootNights}
          onChange={(e) => onChange({ ...value, shootNights: e.target.value as ZodiacRules["shootNights"] })}
        >
          <option value="all">{t("zodiacAllNights")}</option>
          <option value="odd">{t("zodiacOddNights")}</option>
          <option value="even">{t("zodiacEvenNights")}</option>
        </select>
      </Field>
      <Field label={t("zodiacCursedTarget")}>
        <select
          className={fieldClass}
          name="zodiacCursedRole"
          value={value.cursedRole ?? ""}
          onChange={(e) => onChange({ ...value, cursedRole: e.target.value || null })}
        >
          <option value="">{t("zodiacCursedNone")}</option>
          {cursedChoices.map((role) => (
            <option key={role.key} value={role.key}>
              {pick(role.name, role.nameEn)}
            </option>
          ))}
        </select>
      </Field>
    </div>
  );
}
