import type { Metadata } from "next";
import { cookies } from "next/headers";
import { LANG_COOKIE, readLangCookie } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "Delete account · Persian Mafia Unlimited",
};

export default async function DeleteAccountPage() {
  const store = await cookies();
  const fa = readLangCookie(store.get(LANG_COOKIE)?.value) === "fa";

  return (
    <article className="space-y-6 py-2 text-[15px] leading-7 text-ink">
      <header>
        <h1 className="text-2xl font-bold">
          {fa ? "حذف حساب شبهای مافیا نامحدود" : "Delete your Persian Mafia Unlimited account"}
        </h1>
        <p className="mt-2 text-muted">{fa ? "شبهای مافیا نامحدود · Codaze Incorporated" : "Persian Mafia Unlimited · Codaze Incorporated"}</p>
      </header>

      <p>
        {fa
          ? "این صفحه برای برنامهٔ شبهای مافیا نامحدود از Codaze Incorporated است. برای درخواست حذف حساب لازم نیست برنامه را باز کنید."
          : "This page is for the Persian Mafia Unlimited app by Codaze Incorporated. You can request deletion without opening the app."}
      </p>

      <section className="space-y-2">
        <h2 className="text-lg font-bold">{fa ? "مراحل درخواست حذف" : "Steps to request deletion"}</h2>
        <ol className="list-decimal space-y-2 ps-5">
          <li>
            {fa ? "از همان ایمیلی که روی حساب است به " : "From the email address on your account, write to "}
            <a className="text-accent" href="mailto:contact@codaze.com?subject=Delete%20my%20Persian%20Mafia%20Unlimited%20account">
              contact@codaze.com
            </a>
            {fa ? " بنویسید." : "."}
          </li>
          <li>
            {fa
              ? "موضوع نامه را بگذارید: Delete my Persian Mafia Unlimited account"
              : "Use the subject: Delete my Persian Mafia Unlimited account"}
          </li>
          <li>
            {fa
              ? "نام کاربری را در نامه بنویسید. گذرواژه را نفرستید."
              : "Include your username. Do not send your password."}
          </li>
          <li>
            {fa
              ? "حساب را حداکثر تا ۳۰ روز حذف می‌کنیم و وقتی تمام شد به شما ایمیل می‌زنیم."
              : "We delete the account within 30 days and email you when it is done."}
          </li>
        </ol>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold">{fa ? "داده‌ای که حذف می‌شود" : "Data we delete"}</h2>
        <p>
          {fa
            ? "تا ۳۰ روز این‌ها را حذف می‌کنیم و بعد از آن نسخه‌ای نگه نمی‌داریم:"
            : "Within 30 days we delete the following, and we do not keep a copy after that:"}
        </p>
        <ul className="list-disc space-y-1 ps-5">
          <li>{fa ? "نام، نام کاربری، ایمیل، و گذرواژه" : "Your name, username, email, and password"}</li>
          <li>
            {fa
              ? "نشست ورود، و لینک دعوت یا بازیابی گذرواژه"
              : "Sign-in sessions, and invite or password-reset links"}
          </li>
          <li>{fa ? "عضویت شما در باشگاه" : "Your membership in the club"}</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold">{fa ? "داده‌ای که می‌ماند" : "Data we keep"}</h2>
        <p>
          {fa
            ? "شب بازی‌ای که قبلاً انجام شده در تاریخچهٔ گروه می‌ماند: صندلی، نقش، رأی‌ها، نتیجه، و نامی که آن شب نشان داده شده. این رکورد را تا وقتی گروه آن شب را نگه می‌دارد حفظ می‌کنیم. ایمیل و گذرواژه در آن نیست. مدت نگهداری اضافه، جدا از عمر تاریخچهٔ گروه، نداریم."
            : "A game night you already played stays in the group’s history: the seat, role, votes, result, and the name shown that night. We keep that record for as long as the group keeps the night. It does not include your email or password. There is no additional retention period beyond the life of that group history."}
        </p>
        <p>
          {fa
            ? "فایل صدای میکروفون را ذخیره نمی‌کنیم. متن پرسش دستیار فقط همان بازدید روی گوشی می‌ماند."
            : "We do not store microphone recordings. Assistant questions stay on the phone only for that visit."}
        </p>
      </section>
    </article>
  );
}
