import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Vazirmatn } from "next/font/google";
import { LangProvider } from "@/lib/lang";
import { LANG_COOKIE, readLangCookie } from "@/lib/i18n";
import { AppShell } from "@/components/AppShell";
import { getSessionUser } from "@/lib/auth";
import "./globals.css";

const vazir = Vazirmatn({
  variable: "--font-vazir",
  subsets: ["arabic", "latin"],
});

export const metadata: Metadata = {
  title: "مافیا تیم · MafiaTeam",
  description: "Organize, deal, and moderate in-person Mafia nights",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0e1420",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const [user, store] = await Promise.all([getSessionUser(), cookies()]);
  const lang = readLangCookie(store.get(LANG_COOKIE)?.value);
  return (
    <html
      lang={lang}
      dir={lang === "fa" ? "rtl" : "ltr"}
      translate="no"
      className={`notranslate ${vazir.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <LangProvider lang={lang}>
          <AppShell user={user}>{children}</AppShell>
        </LangProvider>
      </body>
    </html>
  );
}
