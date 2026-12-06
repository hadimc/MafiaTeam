"use client";

import { useLang } from "@/lib/lang";

export function AuthLangSwitch() {
  const { fa, setLang } = useLang();
  return (
    <div className="flex justify-end pt-1">
      <button
        type="button"
        onClick={() => setLang(fa ? "en" : "fa")}
        className="min-h-10 rounded-full border border-line px-4 text-sm font-semibold text-muted"
      >
        {fa ? "English" : "فارسی"}
      </button>
    </div>
  );
}
