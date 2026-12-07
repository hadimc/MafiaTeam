"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLang } from "@/lib/lang";

const items = [
  { href: "/admin/events", key: "events" as const },
  { href: "/admin/users", key: "users" as const },
  { href: "/admin/scenarios", key: "scenarios" as const },
  { href: "/admin/rules", key: "rules" as const },
  { href: "/admin/ai", key: "aiNav" as const },
];

export function AdminNav() {
  const { t } = useLang();
  const path = usePathname();

  return (
    <div className="mb-4 space-y-3 pt-3">
      <h1 className="px-1 text-2xl font-bold">{t("admin")}</h1>
      <nav className="flex gap-1 rounded-2xl border border-line bg-bg-elev p-1">
        {items.map((item) => {
          const active = path.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-11 flex-1 items-center justify-center rounded-xl px-1 text-[15px] font-semibold ${
                active ? "bg-accent text-accent-ink" : "text-muted"
              }`}
            >
              {t(item.key)}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
