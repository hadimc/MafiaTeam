import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { LANG_COOKIE, readLangCookie } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "Terms · Persian Mafia Unlimited",
};

export default async function TermsPage() {
  const store = await cookies();
  const fa = readLangCookie(store.get(LANG_COOKIE)?.value) === "fa";

  return (
    <article className="space-y-6 py-2 text-[15px] leading-7 text-ink">
      <header>
        <h1 className="text-2xl font-bold">{fa ? "شرایط استفاده" : "Terms of service"}</h1>
        <p className="mt-2 text-muted">
          {fa
            ? "Persian Mafia Unlimited · Codaze Incorporated · ۱۷ دسامبر ۲۰۲۶"
            : "Persian Mafia Unlimited · Codaze Incorporated · December 17, 2026"}
        </p>
      </header>

      <p>
        {fa
          ? "Persian Mafia Unlimited همراه یک باشگاه برای شب‌های بازی مافیا (بازی اجتماعی دور میز) است و Codaze Incorporated آن را منتشر می‌کند. بازی ویدئویی تک‌نفره نیست."
          : "Persian Mafia Unlimited is a companion for an in-person Mafia party night, published by Codaze Incorporated. It is not a single-player video game."}
      </p>

      <section className="space-y-2">
        <h2 className="text-lg font-bold">{fa ? "حساب" : "Account"}</h2>
        <p>
          {fa
            ? "برای استفاده از باشگاه حساب لازم است. گذرواژه را برای خودتان نگه دارید و با کسی به اشتراک نگذارید."
            : "You need an account to use the club. Keep your password to yourself and do not share it."}
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold">{fa ? "استفادهٔ درست" : "Acceptable use"}</h2>
        <p>
          {fa
            ? "برنامه برای شب بازی گروه شماست. از باشگاه سوءاستفاده نکنید، اعضای دیگر را مختل نکنید، و وارد حساب کس دیگری نشوید. این برنامه برای کودکان زیر ۱۳ سال نیست."
            : "Use the app for your group’s game night. Do not abuse the club, disrupt other members, or get into someone else’s account. The app is not for children under 13."}
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold">{fa ? "شب بازی" : "Game night"}</h2>
        <p>
          {fa
            ? "رکورد شب بازی — صندلی، نقش، رأی‌ها، نتیجه، و نامی که آن شب نشان داده شده — مال گروه است و در تاریخچهٔ گروه می‌ماند. ایمیل و گذرواژه در آن نیست. حذف حساب شما آن شب را از تاریخچهٔ گروه پاک نمی‌کند."
            : "A game-night record — the seat, role, votes, result, and the name shown that night — belongs to the group and stays in the group’s history. It does not include your email or password. Deleting your account does not remove that night from the group."}
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold">{fa ? "وضعیت سرویس" : "The service"}</h2>
        <p>
          {fa
            ? "این سرویس همان‌طور که هست برای یک باشگاه خصوصی ارائه می‌شود."
            : "The service is provided as-is for a private club."}
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold">{fa ? "تماس" : "Contact"}</h2>
        <p>
          {fa ? "پرسش را به " : "Write to "}
          <a className="text-accent" href="mailto:contact@codaze.com">
            contact@codaze.com
          </a>
          {fa ? " بفرستید. " : ". Read the "}
          <Link className="text-accent" href="/privacy">
            {fa ? "حریم خصوصی" : "privacy policy"}
          </Link>
          {fa ? " و " : " and the "}
          <Link className="text-accent" href="/delete-account">
            {fa ? "حذف حساب" : "delete-account page"}
          </Link>
          {fa ? " را ببینید." : "."}
        </p>
      </section>
    </article>
  );
}
