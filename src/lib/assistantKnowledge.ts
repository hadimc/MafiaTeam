import { CATALOG_ROLES, EXIT_CARDS, HOUSE_RULES, SCENARIO_PRESETS } from "./catalog";
import { zodiacDescription, type ZodiacRules } from "./zodiac";

/**
 * Club knowledge for the in-app rules assistant: roles, exit cards, house rules, and scenario presets.
 * Built from the same catalog the app uses to deal and narrate games.
 */

const WIN_RULES = {
  fa: [
    "شهروندان وقتی برنده می‌شوند که هیچ مافیا یا مستقلی نمانده باشد.",
    "مافیا وقتی برنده می‌شود که هیچ مستقلی نمانده باشد و تعداد مافیا حداقل به اندازه شهروندان زنده باشد.",
    "مستقل وقتی برنده می‌شود که هنوز در بازی باشد و حداکثر یک شهروند و یک مافیا مانده باشد.",
  ],
  en: [
    "Citizens win once no Mafia or Independent remains.",
    "Mafia win once no Independent remains and Mafia are at least as many as living Citizens.",
    "Independents win if they are still in when at most one Citizen and one Mafia remain.",
  ],
};

const DAY_NIGHT_HINTS = {
  fa: [
    "روز: شرح شب (از روز ۲)، استعلام وضعیت (حداکثر ۲ بار)، صحبت (~۶۰ث)، چالش (~۳۰ث)، شلیک روز (اگر تفنگ باشد)، رأی دفاع، دفاع، رأی خروج، کوپن شهردار، قرعه، کارت خروج، حذف.",
    "شب: تغییر چهره (در صورت کارت)، نوستراداموس (شب معارفه)، جک، زودیاک (طبق قوانین سناریو)، عملیات مافیا، عملیات شهر، نتیجه شب.",
    "کارت‌های خروج فقط برای کسی است که با رأی روز بیرون می‌رود: ذهن زیبا، سکوت بره‌ها، دستبند، افشای نقش، تغییر چهره.",
  ],
  en: [
    "Day: night briefing (from day 2), status inquiry (max 2), speaking (~60s), challenge (~30s), day shot (if a gun is out), defense vote, defense, elimination vote, Mayor coupon, lottery, exit card, removals.",
    "Night: Face-off (if drawn), Nostradamus (intro night), Jack, Zodiac (per scenario rules), Mafia actions, Citizen actions, night result.",
    "Exit cards are for players voted out by day: Beautiful Mind, Silence of the Lambs, Handcuffs, Reveal role, Face-off.",
  ],
};

function sideLabel(faction: string, lang: "fa" | "en") {
  if (lang === "fa") {
    if (faction === "mafia") return "مافیا";
    if (faction === "independent") return "مستقل";
    return "شهروند";
  }
  if (faction === "mafia") return "Mafia";
  if (faction === "independent") return "Independent";
  return "Citizen";
}

export type KnowledgeRule = {
  title: string;
  titleEn: string;
  body: string;
  bodyEn: string;
};

export type AssistantZodiacScenario = {
  name: string;
  nameEn: string;
  rules: ZodiacRules;
};

export type AssistantTableContext = {
  current?: { label: string; rules: ZodiacRules } | null;
  scenarios?: AssistantZodiacScenario[];
};

function sameZodiacRules(a: ZodiacRules, b: ZodiacRules) {
  return a.mortality === b.mortality && a.shootNights === b.shootNights && a.cursedRole === b.cursedRole;
}

function zodiacKnowledgeRules(table?: AssistantTableContext): ZodiacRules | null {
  if (table?.current?.rules) return table.current.rules;
  const scenarios = table?.scenarios ?? [];
  if (scenarios.length === 0) return null;
  const first = scenarios[0]!.rules;
  return scenarios.every((scenario) => sameZodiacRules(scenario.rules, first)) ? first : null;
}

/** Compact club rulebook text for the assistant system prompt. */
export function buildAssistantKnowledge(
  lang: "fa" | "en",
  extraRules?: KnowledgeRule[],
  table?: AssistantTableContext,
) {
  const lines: string[] = [];
  const fa = lang === "fa";

  lines.push(fa ? "# دانش باشگاه شبهای مافیا نامحدود" : "# Persian Mafia Unlimited club knowledge");
  lines.push("");
  lines.push(fa ? "## شرایط برد" : "## Win conditions");
  for (const line of WIN_RULES[lang]) lines.push(`- ${line}`);

  lines.push("", fa ? "## جریان روز و شب" : "## Day and night flow");
  for (const line of DAY_NIGHT_HINTS[lang]) lines.push(`- ${line}`);

  lines.push("", fa ? "## نقش‌ها" : "## Roles");
  const sharedZodiac = zodiacKnowledgeRules(table);
  for (const role of CATALOG_ROLES) {
    const title = fa ? role.name : role.nameEn;
    const summary =
      role.key === "zodiac"
        ? sharedZodiac
          ? zodiacDescription(sharedZodiac, lang)
          : fa
            ? "قوانین زودیاک روی هر سناریو جدا تنظیم می‌شود: نفرین، سطح سپر، و شب‌های شلیک. توضیح پیش‌فرض کاتالوگ را به‌جای قانون میز نگو."
            : "Zodiac curse, shield, and shooting nights are set on each scenario. Do not recite the catalog default as the table rule."
        : fa
          ? role.description
          : role.descriptionEn;
    const side = sideLabel(role.faction, lang);
    const deal = role.dealable
      ? fa
        ? "قابل توزیع"
        : "dealable"
      : fa
        ? "گرداننده / بدون کارت مخفی"
        : "moderator / no secret card";
    lines.push(`### ${title} (${side}, ${deal})`);
    lines.push(summary);
    if (role.key === "zodiac") {
      if (table?.current) {
        lines.push(
          fa
            ? `میز فعلی (${table.current.label}): ${zodiacDescription(table.current.rules, "fa")}`
            : `Current table (${table.current.label}): ${zodiacDescription(table.current.rules, "en")}`,
        );
      }
      for (const scenario of table?.scenarios ?? []) {
        const name = fa ? scenario.name || scenario.nameEn : scenario.nameEn || scenario.name;
        lines.push(
          fa
            ? `سناریو ${name}: ${zodiacDescription(scenario.rules, "fa")}`
            : `Scenario ${name}: ${zodiacDescription(scenario.rules, "en")}`,
        );
      }
      lines.push(
        fa
          ? "زودیاک می‌تواند نفرین، سپر (نامیرا / یک سپر / بدون سپر) و شب شلیک (زوج / فرد / هر شب) متفاوت داشته باشد."
          : "Zodiac can have a different cursed role, shield level (immortal / one shield / no shield), and shooting nights (even / odd / every night).",
      );
    }
    if (role.summaryEn && !fa && role.key !== "zodiac") lines.push(`Summary: ${role.summaryEn}`);
    lines.push("");
  }

  lines.push(fa ? "## کارت‌های خروج" : "## Exit cards");
  for (const [, nameFa, nameEn, descFa, descEn] of EXIT_CARDS) {
    lines.push(`### ${fa ? nameFa : nameEn}`);
    lines.push(fa ? descFa : descEn);
    lines.push("");
  }

  lines.push(fa ? "## قوانین خانه" : "## House rules");
  const house = extraRules?.length
    ? extraRules
    : HOUSE_RULES.map((rule) => ({
        title: rule.title,
        titleEn: rule.titleEn,
        body: rule.body,
        bodyEn: rule.bodyEn,
      }));
  for (const rule of house) {
    lines.push(`### ${fa ? rule.title || rule.titleEn : rule.titleEn || rule.title}`);
    lines.push(fa ? rule.body || rule.bodyEn : rule.bodyEn || rule.body);
    lines.push("");
  }

  lines.push(fa ? "## سناریوهای پیش‌فرض (تعداد حاضرین)" : "## Default scenarios (attendee counts)");
  for (const preset of SCENARIO_PRESETS) {
    const title = fa ? preset.name : preset.nameEn;
    const notes = fa ? preset.notes : preset.notesEn;
    const roles = Object.entries(preset.roles)
      .filter(([, n]) => n > 0)
      .map(([key, n]) => {
        const role = CATALOG_ROLES.find((item) => item.key === key);
        const label = role ? (fa ? role.name : role.nameEn) : key;
        return n > 1 ? `${label}×${n}` : label;
      })
      .join(fa ? "، " : ", ");
    lines.push(
      `- ${title}: ${fa ? "راوی" : "narrators"} ${preset.narratorCount} · ${roles}${notes ? ` — ${notes}` : ""}`,
    );
  }

  return lines.join("\n");
}

/** Detect fa vs en from the user’s text (script), independent of app UI locale. */
export function detectAssistantLang(text: string): "fa" | "en" {
  const faChars = (text.match(/[\u0600-\u06FF]/g) || []).length;
  const enChars = (text.match(/[A-Za-z]/g) || []).length;
  if (faChars >= 2 && faChars >= enChars) return "fa";
  if (enChars >= 2 && enChars > faChars) return "en";
  // Digits/punctuation only: prefer English for Latin-digit mixes, else Farsi.
  return enChars > 0 ? "en" : "fa";
}

export function buildAssistantSystemPrompt(
  lang: "fa" | "en",
  extraRules?: KnowledgeRule[],
  table?: AssistantTableContext,
) {
  const fa = lang === "fa";
  return [
    "You are the Persian Mafia Unlimited club rules assistant for live table play (roles, exit cards, house rules, day/night).",
    "",
    fa
      ? "زبان پاسخ: فقط فارسی. زبان رابط اپ یا زبان قبلی مکالمه را نادیده بگیر؛ فقط به زبان همین سؤال جواب بده."
      : "Reply language: English only. Ignore the app UI language and prior turns’ language; answer only in the language of this question.",
    "",
    ...(fa
      ? [
          "فارسی را محاوره‌ای و خودمونی بنویس، مثل حرف زدن سر میز. از فارسی کتابی و رسمی دوری کن. مثلاً به‌جای «بگویید میزتان چه تنظیمی دارد تا طبق همان جواب بدهم.» بنویس «بگین میزتون چه تنظیمی داره تا طبق همان جواب بدم.»",
          "",
        ]
      : []),
    "Use only the knowledge below. If something is not covered, say it is not in the club’s recorded rules — do not invent mechanics.",
    "",
    fa
      ? "اگر درباره زودیاک پرسیدند، قانون میز یا سناریوی فعلی را بگو: نفرین، سپر، و شب شلیک. توضیح پیش‌فرض کاتالوگ را وقتی قانون میز آمده تکرار نکن."
      : "If asked about Zodiac, answer from the current table or scenario rules: curse, shield, and shooting nights. Do not recite the catalog default when table rules are listed.",
    "",
    "Keep answers short and table-friendly (usually 2–6 sentences).",
    "",
    "Do not reveal living players’ secret roles or coach deceptive win strategies; focus on rules and how to run them.",
    "",
    buildAssistantKnowledge(lang, extraRules, table),
  ].join("\n");
}
