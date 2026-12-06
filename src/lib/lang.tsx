"use client";

import { createContext, useContext } from "react";
import { useRouter } from "next/navigation";
import { LANG_COOKIE, num, personName, t, type Lang, type Msg } from "./i18n";

const LangContext = createContext<Lang>("fa");

export function LangProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>;
}

export function useLang() {
  const lang = useContext(LangContext);
  const router = useRouter();
  return {
    lang,
    fa: lang === "fa",
    t: (key: Msg) => t(key, lang),
    n: (value: string | number) => num(value, lang),
    name: (person?: { displayName: string; displayNameEn?: string | null } | null) =>
      person ? personName(person, lang) : "—",
    pick: (fa: string | null | undefined, en: string | null | undefined) =>
      (lang === "fa" ? fa || en : en || fa) || "",
    setLang(next: Lang) {
      document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
      router.refresh();
    },
  };
}
