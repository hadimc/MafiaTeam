import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Vazirmatn } from "next/font/google";
import { LangProvider } from "@/lib/lang";
import { LANG_COOKIE, readLangCookie } from "@/lib/i18n";
import { AppShell } from "@/components/AppShell";
import { GroupSwitcherBar } from "@/components/GroupSwitcherBar";
import { NativeSession } from "@/components/NativeSession";
import { getSessionUser } from "@/lib/auth";
import "./globals.css";

const vazir = Vazirmatn({
  variable: "--font-vazir",
  subsets: ["arabic", "latin"],
});

export async function generateMetadata(): Promise<Metadata> {
  const store = await cookies();
  const fa = readLangCookie(store.get(LANG_COOKIE)?.value) === "fa";
  return {
    title: fa ? "شبهای مافیا نامحدود" : "Persian Mafia Ultimated",
    description: "Organize, deal, and moderate in-person Mafia nights",
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0e1420",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const [user, store] = await Promise.all([getSessionUser(), cookies()]);
  const lang = readLangCookie(store.get(LANG_COOKIE)?.value);
  const groupBar =
    user?.activeGroupId ? (
      <GroupSwitcherBar
        user={user}
        lang={lang}
        label={lang === "fa" ? "گروه" : "Group"}
      />
    ) : null;
  return (
    // WebKit writes device-posture and viewport-segment variables onto <html> before hydration.
    <html
      lang={lang}
      dir={lang === "fa" ? "rtl" : "ltr"}
      translate="no"
      className={`notranslate ${vazir.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var c=window.Capacitor;if(c&&typeof c.isNativePlatform==='function'&&c.isNativePlatform())document.documentElement.classList.add('native-app')}catch(e){}",
          }}
        />
      </head>
      <body className="min-h-full">
        <NativeSession />
        <LangProvider lang={lang}>
          <AppShell user={user} groupBar={groupBar}>
            {children}
          </AppShell>
        </LangProvider>
      </body>
    </html>
  );
}
