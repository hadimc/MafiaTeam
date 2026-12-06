import type { Lang } from "./i18n";

const NIGHT_NOTE_FA: Record<string, string> = {
  "Godfather is out. Sixth sense does not apply.": "پدرخوانده بیرون است؛ حس ششم حساب نمی‌شود.",
  "Saul is out. Purchase does not apply.": "ساول بیرون است؛ خرید حساب نمی‌شود.",
  "Lecter is out. That save does not apply.": "لکتر بیرون است؛ نجاتش حساب نمی‌شود.",
  "Matador is out. That block does not apply.": "ماتادور بیرون است؛ بستنش حساب نمی‌شود.",
  "Watson is out. That save does not apply.": "واتسون بیرون است؛ نجاتش حساب نمی‌شود.",
  "Leon is out. That shot does not apply.": "لئون بیرون است؛ شلیکش حساب نمی‌شود.",
  "Kane is out. Sitting with that player does not apply.": "کین بیرون است؛ نشستنش حساب نمی‌شود.",
  "Constantine is out. Nobody returns.": "کنستانتین بیرون است؛ کسی برنمی‌گردد.",
  "Zodiac is out. That shot does not apply.": "زودیاک بیرون است؛ شلیکش حساب نمی‌شود.",
  "Matador blocked Watson. That save does not apply.": "ماتادور توانایی واتسون را گرفت؛ نجاتش حساب نمی‌شود.",
  "Handcuffs disabled Watson. That save does not apply.": "دستبند توانایی واتسون را گرفت؛ نجاتش حساب نمی‌شود.",
  "Matador blocked Leon. That shot does not apply.": "ماتادور توانایی لئون را گرفت؛ شلیکش حساب نمی‌شود.",
  "Handcuffs disabled Leon. That shot does not apply.": "دستبند توانایی لئون را گرفت؛ شلیکش حساب نمی‌شود.",
  "Matador blocked Lecter. That save does not apply.": "ماتادور توانایی لکتر را گرفت؛ نجاتش حساب نمی‌شود.",
  "Handcuffs disabled Lecter. That save does not apply.": "دستبند توانایی لکتر را گرفت؛ نجاتش حساب نمی‌شود.",
  "Matador blocked Kane. Sitting with that player does not apply.": "ماتادور توانایی کین را گرفت؛ نشستنش حساب نمی‌شود.",
  "Handcuffs disabled Kane. Sitting with that player does not apply.": "دستبند توانایی کین را گرفت؛ نشستنش حساب نمی‌شود.",
  "Matador blocked Constantine. Nobody returns.": "ماتادور توانایی کنستانتین را گرفت؛ کسی برنمی‌گردد.",
  "Handcuffs disabled Constantine. Nobody returns.": "دستبند توانایی کنستانتین را گرفت؛ کسی برنمی‌گردد.",
  "Matador blocked the Godfather. The mafia main action does not apply.":
    "ماتادور توانایی پدرخوانده را گرفت؛ کار اصلی مافیا حساب نمی‌شود.",
  "Handcuffs disabled the Godfather. The mafia main action does not apply.":
    "دستبند توانایی پدرخوانده را گرفت؛ کار اصلی مافیا حساب نمی‌شود.",
  "Matador blocked Saul. That purchase does not apply.": "ماتادور توانایی ساول را گرفت؛ خرید حساب نمی‌شود.",
  "Handcuffs disabled Saul. That purchase does not apply.": "دستبند توانایی ساول را گرفت؛ خرید حساب نمی‌شود.",
  "Matador blocked Zodiac. That shot does not apply.": "ماتادور توانایی زودیاک را گرفت؛ شلیکش حساب نمی‌شود.",
  "Handcuffs disabled Zodiac. That shot does not apply.": "دستبند توانایی زودیاک را گرفت؛ شلیکش حساب نمی‌شود.",
  "Matador blocked Matador. That block does not apply.": "ماتادور خودش بسته شد؛ بستنش حساب نمی‌شود.",
  "Handcuffs disabled Matador. That block does not apply.": "دستبند توانایی ماتادور را گرفت؛ بستنش حساب نمی‌شود.",
  "Night-immune. The mafia shot does nothing.": "این نقش در شب نمی‌میرد؛ شلیک مافیا اثری ندارد.",
  "Watson saved the mafia-shot target. They stay.": "واتسون هدف مافیا را نجات داد؛ می‌ماند.",
  "Leon’s vest absorbed the mafia shot. They stay.": "جلیقهٔ لئون شلیک مافیا را گرفت؛ می‌ماند.",
  "Zodiac’s shield absorbed the mafia shot. They stay.": "سپر زودیاک شلیک مافیا را گرفت؛ می‌ماند.",
  "Shield broken. That player stays.": "جلیقه شکست؛ بازیکن می‌ماند.",
  "Mafia shot stands. That player leaves.": "شلیک مافیا درست بود؛ بازیکن بیرون می‌رود.",
  "Sixth sense confirmed. That player leaves.": "حس ششم درست بود؛ بازیکن بیرون می‌رود.",
  "Sixth sense was a wrong guess. That player stays.": "حس ششم اشتباه بود؛ بازیکن می‌ماند.",
  "Sixth sense recorded. Mark Correct or Wrong.": "حس ششم ثبت شد؛ «درست» یا «غلط» را بزنید.",
  "Saul’s purchase is not available until Mafia has lost a member.": "تا وقتی مافیا یک نفر از دست نداده، خرید ممکن نیست.",
  "Saul’s purchase succeeded. That player is Simple Mafia from tonight on.":
    "خرید ساول موفق بود؛ این بازیکن از امشب مافیای ساده است.",
  "Saul’s purchase failed. That player already has a role.": "خرید ساول ناموفق بود؛ این بازیکن نقش دارد.",
  "Night-immune. Leon’s shot does nothing.": "این نقش در شب نمی‌میرد؛ شلیک لئون اثری ندارد.",
  "Zodiac’s shield absorbed Leon’s shot. They stay.": "سپر زودیاک شلیک لئون را گرفت؛ می‌ماند.",
  "Citizen hit. Leon is out. The citizen stays.": "لئون به شهروند زد؛ خود لئون بیرون می‌رود و شهروند می‌ماند.",
  "Lecter saved the Leon target. They stay.": "لکتر هدف لئون را نجات داد؛ می‌ماند.",
  "Leon’s shot stands. That player leaves.": "شلیک لئون درست بود؛ بازیکن بیرون می‌رود.",
  "Kane sat with Mafia. Kane leaves the following night.": "کین با مافیا نشست؛ کین شب بعد بیرون می‌رود.",
  "Kane sat with someone who is not Mafia. Nothing happens.": "کین با کسی نشست که مافیا نیست؛ اتفاقی نمی‌افتد.",
  "Kane sat with Mafia last night. Kane leaves.": "کین دیشب کنار مافیا نشست؛ امشب کین بیرون می‌رود.",
  "Zodiac misfired on the cursed role. The shot fails and Zodiac leaves instead.":
    "زودیاک به نقش نفرین‌شده زد؛ شلیک بی‌اثر است و خود زودیاک بیرون می‌رود.",
  "Watson saved the Zodiac target. They stay.": "واتسون هدف زودیاک را نجات داد؛ می‌ماند.",
  "Zodiac’s shot hit the shield. That player stays.": "شلیک زودیاک به جلیقه خورد؛ بازیکن می‌ماند.",
  "Zodiac’s shot stands. That player leaves.": "شلیک زودیاک درست بود؛ بازیکن بیرون می‌رود.",
  "The curse victim leaves, so Jack leaves too.": "طلسم‌شدهٔ جک بیرون می‌رود؛ پس جک هم بیرون می‌رود.",
  "Constantine returns a player.": "کنستانتین یک نفر را برمی‌گرداند.",
  "Nobody leaves or returns. No kill or revive was recorded.": "کسی بیرون نمی‌رود و کسی برنمی‌گردد.",
  "Night resolved": "شب تمام شد",
};

export function nightNoteText(note: string, lang: Lang) {
  if (lang === "en") return note;
  return NIGHT_NOTE_FA[note] ?? note;
}
