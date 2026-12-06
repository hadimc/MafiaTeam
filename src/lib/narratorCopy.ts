import type { Lang } from "./i18n";
import type { StepKey } from "./narratorSteps";

export type StepCopy = {
  title: string;
  /** Read to the table. */
  say: string[];
  /** Read after the pick, usually the sleep line. */
  after?: string;
  /** Question above the seat table. */
  ask?: string;
  /** Answer when the role does nothing. */
  none?: string;
  /** Short narrator-only guidance. */
  help?: string;
};

type Ctx = { intro: boolean; mayor: boolean };

type Bi = { fa: StepCopy; en: StepCopy };

function role(fa: string, en: string, ask: [string, string], none: [string, string], wake: [string, string]): Bi {
  return {
    fa: { title: fa, say: [wake[0]], after: `${fa} بخوابد.`, ask: ask[0], none: none[0] },
    en: { title: en, say: [wake[1]], after: `${en}, go to sleep.`, ask: ask[1], none: none[1] },
  };
}

function copyFor(key: StepKey, ctx: Ctx): Bi {
  switch (key) {
    case "faceChange":
      return {
        fa: {
          title: "تغییر چهره",
          say: [],
          help: "کسی که امروز بیرون رفت از قبل انتخاب شده است؛ اگر کس دیگری است، دوباره بزنید و عوضش کنید. بعد یک نفر از داخل بازی را انتخاب کنید و «نقش‌ها را جابه‌جا کن» را بزنید.",
        },
        en: {
          title: "Face-off",
          say: [],
          help: "Today’s leaver is already picked as the player who is out; tap again to change. Then pick a player still in and tap Swap.",
        },
      };
    case "nostradamus":
      return role(
        "نوستراداموس",
        "Nostradamus",
        ["نوستراداموس چه کسی را انتخاب کرد؟", "Who did Nostradamus pick?"],
        ["کسی را انتخاب نکرد", "Picked nobody"],
        ["نوستراداموس بیدار شود.", "Nostradamus, wake up."],
      );
    case "jack":
      return role(
        "جک",
        "Jack",
        ["جک چه کسی را طلسم کرد؟", "Who did Jack curse?"],
        ["", ""],
        ["جک بیدار شود و یک نفر را طلسم کند.", "Jack, wake up and curse one player."],
      );
    case "zodiac":
      if (ctx.intro) {
        return {
          fa: { title: "زودیاک", say: ["زودیاک بیدار شود و لایک بدهد."], after: "زودیاک بخوابد." },
          en: { title: "Zodiac", say: ["Zodiac, wake up and give a thumbs-up."], after: "Zodiac, go to sleep." },
        };
      }
      return role(
        "زودیاک",
        "Zodiac",
        ["زودیاک به چه کسی شلیک کرد؟", "Who did the Zodiac shoot?"],
        ["شلیک نکرد", "Did not shoot"],
        ["زودیاک بیدار شود.", "Zodiac, wake up."],
      );
    case "mafiaIntro":
      return {
        fa: {
          title: "آشنایی مافیا",
          say: ["تیم مافیا بیدار شوند و همدیگر را بشناسند."],
          after: "مافیا بخوابند.",
          help: "نقش‌ها را به این ترتیب صدا بزنید؛ هر نفر لایک بدهد. امشب کسی شلیک نمی‌کند.",
        },
        en: {
          title: "Meet the Mafia",
          say: ["Mafia, wake up and meet each other."],
          after: "Mafia, go to sleep.",
          help: "Call the roles in this order; each gives a thumbs-up. No shot tonight.",
        },
      };
    case "mafia":
      return {
        fa: {
          title: "تیم مافیا",
          say: ["تیم مافیا بیدار شوند."],
          after: "مافیا بخوابند.",
          ask: "مافیا چه کار کرد؟",
          none: "کاری نکردند",
        },
        en: {
          title: "Mafia",
          say: ["Mafia, wake up."],
          after: "Mafia, go to sleep.",
          ask: "What did the Mafia do?",
          none: "Did nothing",
        },
      };
    case "lecter":
      return role(
        "دکتر لکتر",
        "Dr. Lecter",
        ["لکتر چه کسی را نجات داد؟", "Who did Lecter save?"],
        ["کسی را نجات نداد", "Saved nobody"],
        ["دکتر لکتر بیدار شود و یکی از هم‌تیمی‌هایش را نجات دهد.", "Dr. Lecter, wake up and save one teammate."],
      );
    case "matador":
      return role(
        "ماتادور",
        "Matador",
        ["ماتادور توانایی چه کسی را گرفت؟", "Whose ability did the Matador take?"],
        ["کسی را انتخاب نکرد", "Picked nobody"],
        ["ماتادور بیدار شود و توانایی یک نفر را برای امشب بگیرد.", "Matador, wake up and take one player's ability for tonight."],
      );
    case "townIntro":
      return {
        fa: {
          title: "آشنایی شهر",
          say: ["شهروندها، وقتی اسم نقش‌تان را می‌گویم، با چشم بسته لایک بدهید."],
          help: "نقش‌ها را به این ترتیب صدا بزنید. امشب کسی توانایی ندارد.",
        },
        en: {
          title: "Meet the town",
          say: ["Citizens, when I name your role, give a thumbs-up with your eyes closed."],
          help: "Call the roles in this order. No abilities tonight.",
        },
      };
    case "watson":
      return role(
        "دکتر واتسون",
        "Dr. Watson",
        ["واتسون چه کسی را نجات داد؟", "Who did Watson save?"],
        ["کسی را نجات نداد", "Saved nobody"],
        ["دکتر واتسون بیدار شود و یک نفر را نجات دهد.", "Dr. Watson, wake up and save one player."],
      );
    case "leon":
      return role(
        "لئون",
        "Leon",
        ["لئون به چه کسی شلیک کرد؟", "Who did Leon shoot?"],
        ["شلیک نکرد", "Did not shoot"],
        ["لئون بیدار شود. اگر می‌خواهد شلیک کند.", "Leon, wake up. Shoot if you want to."],
      );
    case "kane":
      return role(
        "همشهری کین",
        "Citizen Kane",
        ["کین با چه کسی نشست؟", "Who did Kane sit with?"],
        ["با کسی ننشست", "Sat with nobody"],
        [
          "همشهری کین بیدار شود. اگر می‌خواهد با کسی بنشیند، او را نشان دهد.",
          "Citizen Kane, wake up. If you want to sit with someone, point to them.",
        ],
      );
    case "detective":
      return role(
        "کارآگاه",
        "Detective",
        ["کارآگاه از چه کسی استعلام گرفت؟", "Who did the Detective check?"],
        ["استعلام نگرفت", "Checked nobody"],
        ["کارآگاه بیدار شود و استعلام یک نفر را بگیرد.", "Detective, wake up and check one player."],
      );
    case "constantine":
      return role(
        "کنستانتین",
        "Constantine",
        ["کنستانتین چه کسی را برگرداند؟", "Who did Constantine bring back?"],
        ["کسی را برنگرداند", "Brought nobody back"],
        ["کنستانتین بیدار شود. اگر می‌خواهد یک نفر را به بازی برگرداند.", "Constantine, wake up. Bring one player back if you want to."],
      );
    case "gunner":
      return role(
        "تفنگدار",
        "Gunner",
        ["تفنگ را به چه کسی داد؟", "Who got the gun?"],
        ["تفنگ نداد", "Gave no gun"],
        ["تفنگدار بیدار شود. اگر می‌خواهد به کسی تفنگ بدهد.", "Gunner, wake up. Give someone a gun if you want to."],
      );
    case "nightEnd":
      return {
        fa: {
          title: "نتیجهٔ شب",
          say: [],
          help: "این صفحه را بلند نخوانید. اگر درست است «شروع روز» را بزنید تا صندلی‌ها به‌روز شوند.",
        },
        en: {
          title: "Night result",
          say: [],
          help: "Do not read this aloud. If it looks right, tap Start day and the seats update.",
        },
      };
    case "nightBrief":
      return {
        fa: { title: "گزارش شب", say: [], help: "فقط اسم‌ها را بگویید؛ دلیل را نگویید." },
        en: { title: "Night report", say: [], help: "Say names only, never why." },
      };
    case "inquiry":
      return {
        fa: {
          title: "استعلام",
          say: [],
          help: "فقط اگر بازیکنان استعلام خواستند (حداکثر دو بار در کل بازی) بخوانید و «ثبت استعلام» را بزنید. وگرنه «بعدی».",
        },
        en: {
          title: "Inquiry",
          say: [],
          help: "Only if the table asks (twice per game at most): read it and tap Record. Otherwise tap Next.",
        },
      };
    case "speak":
      if (ctx.intro) {
        return {
          fa: {
            title: "معارفه",
            say: ["روز معارفه است. هر نفر به نوبت خودش را معرفی کند."],
            help: "روی اسم کسی که صحبت می‌کند بزنید و ساعت را شروع کنید.",
          },
          en: {
            title: "Introductions",
            say: ["It's introduction day. Introduce yourselves in turn."],
            help: "Tap whoever is speaking and start the clock.",
          },
        };
      }
      return {
        fa: {
          title: "صحبت‌ها",
          say: ["صبح بخیر. به نوبت صحبت کنید؛ هر نفر یک دقیقه."],
          help: "روی اسم کسی که صحبت می‌کند بزنید. برای چالش، ساعت ۳۰ ثانیه را بزنید.",
        },
        en: {
          title: "Talking",
          say: ["Good morning. Speak in turn, one minute each."],
          help: "Tap whoever is speaking. For a challenge, use the 30-second clock.",
        },
      };
    case "dayShot":
      return {
        fa: {
          title: "شلیک روز",
          say: [],
          help: "اگر کسی که تفنگ دارد در چالش شلیک کرد، اینجا ثبت کنید. تیر جنگی بازیکن را بیرون می‌کند.",
        },
        en: {
          title: "Day shot",
          say: [],
          help: "If a gun holder shoots during a challenge, record it here. A real round removes the player.",
        },
      };
    case "defenseVote":
      return {
        fa: {
          title: "رأی برای دفاع",
          say: ["برای رفتن به دفاع رأی‌گیری می‌کنیم."],
          help: "اسم هر بازیکن را بگویید و دست‌ها را بشمارید. برای رفتن به دفاع، نصف بازیکنان زنده منهای یک رأی لازم است.",
        },
        en: {
          title: "Defense vote",
          say: ["We vote on who goes to defense."],
          help: "Name each player and count hands. Going to defense needs half the living players minus one.",
        },
      };
    case "defense":
      return {
        fa: {
          title: "دفاع",
          say: ["متهم‌ها به نوبت دفاع کنند؛ هر نفر یک دقیقه."],
          help: "روی اسم متهمی که صحبت می‌کند بزنید و ساعت را شروع کنید.",
        },
        en: {
          title: "Defense",
          say: ["Defenders speak in turn, one minute each."],
          help: "Tap the defender who is speaking and start the clock.",
        },
      };
    case "elimVote":
      return {
        fa: {
          title: "رأی خروج",
          say: [ctx.mayor ? "همه چشم‌ها را ببندند. برای خروج رأی‌گیری می‌کنیم." : "برای خروج رأی‌گیری می‌کنیم."],
          ask: "چه کسی رأی خروج آورد؟",
          help: "یک متهم: نصف منهای یک رأی لازم است. چند متهم: هرکس بیشترین رأی را بیاورد بیرون می‌رود. روی متهمی بزنید که رأی خروج آورد.",
        },
        en: {
          title: "Elimination vote",
          say: [ctx.mayor ? "Everyone close your eyes. We vote on who leaves." : "We vote on who leaves."],
          ask: "Who got the exit votes?",
          help: "One defender: half minus one votes. Several: the most votes leaves. Tap the defender who got the exit votes.",
        },
      };
    case "mayorVeto":
      return {
        fa: {
          title: "شهردار",
          say: [],
          ask: "شهردار از کوپنش استفاده کرد؟",
          none: "استفاده نکرد",
          help: "شهردار فقط یک کوپن دارد: یا رأی‌گیری امروز را باطل می‌کند، یا یک نفر را بیرون می‌فرستد.",
        },
        en: {
          title: "Mayor",
          say: [],
          ask: "Did the Mayor use the coupon?",
          none: "Did not use it",
          help: "The Mayor has one coupon: cancel today’s vote, or send one player out.",
        },
      };
    case "lottery":
      return {
        fa: {
          title: "قرعهٔ خروج",
          say: [],
          help: "فقط اگر رأی دو متهم مساوی شد: کارت آبی یا سبز بکشید. وگرنه «بعدی».",
        },
        en: {
          title: "Exit lottery",
          say: [],
          help: "Only if two defenders tie: draw Blue or Green. Otherwise tap Next.",
        },
      };
    case "exitCard":
      return {
        fa: {
          title: "کارت خروج",
          say: [],
          help: "کسی که با رأی بیرون رفت یک کارت می‌کشد. کارت کشیده‌شده از دسته بیرون می‌رود.",
        },
        en: {
          title: "Exit card",
          say: [],
          help: "Whoever was voted out draws one card. A drawn card leaves the deck.",
        },
      };
    case "removePlayers":
      return {
        fa: {
          title: "چه کسی بیرون رفت",
          say: [],
          ask: "چه کسی امروز بیرون رفت؟",
          help: "پیشنهاد از رأی خروج یا تصمیم شهردار می‌آید. اگر درست است «تأیید» را بزنید؛ وگرنه روی کس دیگری بزنید. اشتباه شد؟ «برگرداندن» را بزنید.",
        },
        en: {
          title: "Who left",
          say: [],
          ask: "Who left today?",
          help: "The suggestion comes from the exit vote or the Mayor. If it’s right, tap Confirm; otherwise tap someone else. Mistake? Tap Undo.",
        },
      };
  }
}

export function stepCopy(key: StepKey, lang: Lang, ctx: Ctx): StepCopy {
  return copyFor(key, ctx)[lang];
}

export function stageName(stage: { kind: "day" | "night"; n: number }, lang: Lang, digits: (value: number) => string) {
  if (lang === "fa") {
    if (stage.n === 0) return stage.kind === "day" ? "روز معارفه" : "شب معارفه";
    return stage.kind === "day" ? `روز ${digits(stage.n)}` : `شب ${digits(stage.n)}`;
  }
  if (stage.n === 0) return stage.kind === "day" ? "Introduction day" : "Introduction night";
  return stage.kind === "day" ? `Day ${stage.n}` : `Night ${stage.n}`;
}
