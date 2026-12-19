import type { Metadata } from "next";
import { cookies } from "next/headers";
import { LANG_COOKIE, readLangCookie } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "Support · Persian Mafia Ultimated",
};

export default async function SupportPage() {
  const store = await cookies();
  const fa = readLangCookie(store.get(LANG_COOKIE)?.value) === "fa";

  return (
    <article className="space-y-6 py-2 text-[15px] leading-7 text-ink">
      <header>
        <h1 className="text-2xl font-bold">{fa ? "پشتیبانی" : "Support"}</h1>
        <p className="mt-2 text-muted">{fa ? "شبهای مافیا نامحدود · Codaze Incorporated" : "Persian Mafia Ultimated · Codaze Incorporated"}</p>
      </header>
      <p>
        {fa
          ? "برای ورود، دعوت، میکروفون دستیار، یا یک شب بازی که درست پیش نمی‌رود، به همان ایمیلی که برنامه را منتشر کرده بنویسید."
          : "For sign-in, invitations, the assistant microphone, or a game night that is not behaving, write to the publisher."}
      </p>
      <p>
        <a className="text-accent" href="mailto:contact@codaze.com">
          contact@codaze.com
        </a>
      </p>
      <p className="text-muted">
        {fa
          ? "در نامه نام کاربری و اینکه روی آیفون، اندروید، یا وب هستید را بگویید. گذرواژه را نفرستید."
          : "Include your username and whether you are on iPhone, Android, or the web. Do not send your password."}
      </p>
    </article>
  );
}
