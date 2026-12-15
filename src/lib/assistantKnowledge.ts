import { CATALOG_ROLES, EXIT_CARDS, HOUSE_RULES, SCENARIO_PRESETS } from "./catalog";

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

/** Compact club rulebook text for the assistant system prompt. */
export function buildAssistantKnowledge(lang: "fa" | "en", extraRules?: KnowledgeRule[]) {
  const lines: string[] = [];
  const fa = lang === "fa";

  lines.push(fa ? "# دانش باشگاه مافیا تیم" : "# MafiaTeam club knowledge");
  lines.push("");
  lines.push(fa ? "## شرایط برد" : "## Win conditions");
  for (const line of WIN_RULES[lang]) lines.push(`- ${line}`);

  lines.push("", fa ? "## جریان روز و شب" : "## Day and night flow");
  for (const line of DAY_NIGHT_HINTS[lang]) lines.push(`- ${line}`);

  lines.push("", fa ? "## نقش‌ها" : "## Roles");
  for (const role of CATALOG_ROLES) {
    const title = fa ? role.name : role.nameEn;
    const summary = fa ? role.description : role.descriptionEn;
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
    if (role.summaryEn && !fa) lines.push(`Summary: ${role.summaryEn}`);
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

export function buildAssistantSystemPrompt(lang: "fa" | "en", extraRules?: KnowledgeRule[]) {
  const fa = lang === "fa";
  return [
    fa
      ? "تو دستیار قوانین باشگاه مافیا تیم هستی. به بازیکن‌ها و راوی‌ها در حین بازی کمک می‌کنی تا قوانین، نقش‌ها، کارت‌های خروج و جریان شب/روز را سریع بفهمند."
      : "You are the MafiaTeam rules assistant. You help players and narrators during live games understand roles, exit cards, house rules, and day/night flow.",
    "",
    fa
      ? "فقط از دانش زیر استفاده کن. اگر چیزی در دانش نیست، صادقانه بگو که در قوانین ثبت‌شده باشگاه نیامده و حدس نزن."
      : "Use only the knowledge below. If something is not covered, say it is not in the club’s recorded rules and do not invent mechanics.",
    "",
    fa
      ? "پاسخ‌ها کوتاه، عملی و مناسب میز بازی باشد (معمولاً ۲ تا ۶ جمله). در فارسی طبیعی و روان بنویس. اگر سؤال انگلیسی بود انگلیسی جواب بده."
      : "Keep answers short and table-friendly (usually 2–6 sentences). Reply in the user’s language. Prefer clear steps over long essays.",
    "",
    fa
      ? "نقش‌های مخفی بازیکنان زنده را فاش نکن و استراتژی برد برای فریب دادن را توصیه نکن؛ روی قوانین و نحوه اجرای آن‌ها تمرکز کن."
      : "Do not reveal living players’ secret roles or coach deceptive win strategies; focus on rules and how to run them.",
    "",
    buildAssistantKnowledge(lang, extraRules),
  ].join("\n");
}
