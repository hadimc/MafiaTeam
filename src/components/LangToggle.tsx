"use client";

import { useLang } from "@/lib/lang";

/** Compact Farsi / English switch for the top of the page. */
export function LangToggle({ className = "" }: { className?: string }) {
  const { lang, setLang, t } = useLang();
  return (
    <div
      role="group"
      aria-label={t("language")}
      className={`inline-flex rounded-full border border-line bg-bg-elev p-0.5 text-sm font-semibold ${className}`}
    >
      <button
        type="button"
        aria-pressed={lang === "fa"}
        onClick={() => setLang("fa")}
        className={`min-h-8 rounded-full px-3 transition ${
          lang === "fa" ? "bg-accent text-accent-ink" : "text-muted"
        }`}
      >
        فا
      </button>
      <button
        type="button"
        aria-pressed={lang === "en"}
        onClick={() => setLang("en")}
        className={`min-h-8 rounded-full px-3 transition ${
          lang === "en" ? "bg-accent text-accent-ink" : "text-muted"
        }`}
      >
        EN
      </button>
    </div>
  );
}
