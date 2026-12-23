import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { LANG_COOKIE, readLangCookie } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "Privacy · Persian Mafia Unlimited",
};

export default async function PrivacyPage() {
  const store = await cookies();
  const fa = readLangCookie(store.get(LANG_COOKIE)?.value) === "fa";

  return (
    <article className="space-y-6 py-2 text-[15px] leading-7 text-ink">
      <header>
        <h1 className="text-2xl font-bold">{fa ? "حریم خصوصی" : "Privacy policy"}</h1>
        <p className="mt-2 text-muted">
          {fa ? "شبهای مافیا نامحدود · Codaze Incorporated · ۱۶ دسامبر ۲۰۲۶" : "Persian Mafia Unlimited · Codaze Incorporated · December 16, 2026"}
        </p>
      </header>

      <p>
        {fa
          ? "این برنامه همراه یک باشگاه برای شب‌های بازی مافیا (بازی اجتماعی دور میز) است. بازی ویدئویی تک‌نفره نیست. این صفحه می‌گوید چه داده‌ای جمع می‌شود و برای چه."
          : "This app is a companion for an in-person Mafia party night. It is not a single-player video game. This page says what we collect and why."}
      </p>

      <section className="space-y-2">
        <h2 className="text-lg font-bold">{fa ? "حساب" : "Account"}</h2>
        <p>
          {fa
            ? "نام، نام کاربری، ایمیل، و گذرواژه (فقط به‌صورت رمزنگاری‌شده) را نگه می‌داریم تا وارد شوید، عضو گروه بمانید، و دعوت یا بازیابی گذرواژه بفرستیم."
            : "We store your name, username, email, and password (as a hash only) so you can sign in, stay in your group, and receive invite or password-reset mail."}
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold">{fa ? "شب بازی" : "Game night"}</h2>
        <p>
          {fa
            ? "گروه، رویداد، ثبت‌نام، نقش‌های تقسیم‌شده، رأی‌ها، نتیجه، و رتبه‌بندی روی سرور باشگاه ذخیره می‌شود تا گرداننده و اعضا همان شب را ادامه دهند."
            : "Your group, events, registrations, dealt roles, votes, results, and rankings are stored on the club server so the host and members can run that night."}
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold">{fa ? "ورود روی گوشی" : "Sign-in on the phone"}</h2>
        <p>
          {fa
            ? "وب‌سایت یک کوکی نشست تا ۱۴ روز نگه می‌دارد. برنامهٔ گوشی یک کوکی کوتاه ۱۲ ساعته در نمای وب دارد و یک نشانهٔ ۹۰ روزه در جاکلیدی iOS یا حافظهٔ رمزنگاری‌شدهٔ اندروید. با خروج، هر دو پاک می‌شوند."
            : "The website keeps a session cookie for up to 14 days. The phone app keeps a 12-hour cookie in the web view and a 90-day token in the iOS Keychain or Android encrypted storage. Sign-out clears both."}
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold">{fa ? "صدا و دستیار" : "Voice and the assistant"}</h2>
        <p>
          {fa
            ? "میکروفون فقط وقتی روشن می‌شود که خودتان در دستیار قوانین دکمهٔ ضبط را بزنید. یک برش کوتاه صدا به سرور ما می‌رود و برای تبدیل به متن به OpenAI فرستاده می‌شود. فایل صدا را نگه نمی‌داریم. متن پرسش در همان نشست برنامه روی گوشی می‌ماند و با ترک دستیار یا بستن برنامه پاک می‌شود."
            : "The microphone turns on only when you tap record in the rules assistant. A short clip is uploaded to our server and sent to OpenAI to be transcribed. We do not keep the audio file. The question text stays in that visit on the phone and is cleared when you leave the assistant or close the app."}
        </p>
        <p>
          {fa
            ? "پاسخ دستیار، و در پایان بعضی بازی‌ها انتخاب «بازیکن برتر»، از یک سرویس سازگار با OpenAI که گردانندهٔ گروه تنظیم کرده فرستاده می‌شود. این داده‌ها برای تبلیغ یا فروش به کار نمی‌رود."
            : "The assistant’s reply, and on some finished games the “player of the game” line, is produced by an OpenAI-compatible service the group host configures. We do not sell this data or use it for ads."}
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold">{fa ? "چه چیزی نمی‌کنیم" : "What we do not do"}</h2>
        <p>
          {fa
            ? "تبلیغ نداریم، داده را نمی‌فروشیم، و فعالیت شما را بین برنامه‌های دیگر ردیابی نمی‌کنیم. برنامه برای کودکان زیر ۱۳ سال ساخته نشده است."
            : "We do not show ads, sell data, or track you across other companies’ apps. The app is not directed at children under 13."}
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold">{fa ? "تماس" : "Contact"}</h2>
        <p>
          {fa ? "برای حذف حساب، مراحل را در " : "To delete your account, follow the steps at "}
          <Link className="text-accent" href="/delete-account">
            {fa ? "صفحهٔ حذف حساب" : "the delete-account page"}
          </Link>
          {fa ? " ببینید. شرایط استفاده در " : ". The terms of service are on "}
          <Link className="text-accent" href="/terms">
            {fa ? "صفحهٔ شرایط استفاده" : "the terms page"}
          </Link>
          {fa ? " است. پرسش حریم خصوصی را به " : ". For a privacy question, write to "}
          <a className="text-accent" href="mailto:contact@codaze.com">
            contact@codaze.com
          </a>
          {fa ? " بفرستید." : "."}
        </p>
      </section>
    </article>
  );
}
