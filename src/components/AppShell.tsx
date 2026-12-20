"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { useLang } from "@/lib/lang";
import { LangToggle } from "@/components/LangToggle";
import { Icon, type IconName } from "@/components/ui";
import type { SessionUser } from "@/lib/auth";

type Tab = { href: string; icon: IconName; label: string; match: (path: string) => boolean };

export function AppShell({
  children,
  user,
  groupBar,
}: {
  children: React.ReactNode;
  user: SessionUser | null;
  groupBar?: React.ReactNode;
}) {
  const { t } = useLang();
  const path = usePathname();
  const topRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const bar = topRef.current;
    if (!bar) return;
    const publish = () => {
      document.documentElement.style.setProperty("--app-top-height", `${bar.offsetHeight}px`);
    };
    publish();
    const observer = new ResizeObserver(publish);
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);
  const fullScreen = path.startsWith("/games/");
  const authPath =
    path === "/login" ||
    path === "/signup" ||
    path === "/forgot" ||
    path.startsWith("/invite/") ||
    path.startsWith("/reset/") ||
    path.startsWith("/verify/");
  const showTabs = Boolean(user) && !fullScreen && !authPath;
  // Group is only known after sign-in, and only inside the app — never on auth screens.
  const showGroupBar = Boolean(user && groupBar && !fullScreen && !authPath);

  const tabs: Tab[] = [
    {
      href: "/dashboard",
      icon: "home",
      label: t("home"),
      match: (p) => p === "/dashboard" || p.startsWith("/events/") || p === "/past",
    },
    { href: "/assistant", icon: "chat", label: t("assistant"), match: (p) => p === "/assistant" },
    { href: "/rankings", icon: "trophy", label: t("rankings"), match: (p) => p === "/rankings" },
    { href: "/profile", icon: "user", label: t("me"), match: (p) => p === "/profile" || p === "/rules" },
    ...(user?.isGroupAdmin
      ? [{ href: "/admin", icon: "shield" as const, label: t("admin"), match: (p: string) => p.startsWith("/admin") }]
      : []),
    ...(user?.isSuperAdmin
      ? [{ href: "/platform", icon: "shield" as const, label: t("platform"), match: (p: string) => p.startsWith("/platform") }]
      : []),
  ];

  return (
    <div className="min-h-dvh">
      <div className="mx-auto flex min-h-dvh max-w-md flex-col">
        <div
          ref={topRef}
          className={`safe-top sticky top-0 z-40 flex shrink-0 items-center gap-3 bg-bg px-4 ${
            showGroupBar ? "border-b border-line pb-2" : "justify-end pb-2"
          } ${fullScreen ? "border-b border-line pb-2" : ""}`}
        >
          {showGroupBar ? <div className="min-w-0 flex-1">{groupBar}</div> : null}
          <LangToggle />
        </div>
        <main
          className={`flex flex-1 flex-col ${fullScreen ? "" : "px-4 pt-3"} ${
            showTabs ? "pb-28" : fullScreen ? "" : "pb-8"
          }`}
        >
          {children}
        </main>
      </div>
      {showTabs ? (
        <nav
          aria-label={t("mainMenu")}
          className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 backdrop-blur-md"
        >
          <div className="mx-auto flex max-w-md px-2 pt-1.5">
            {tabs.map((tab) => {
              const active = tab.match(path);
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl text-xs font-semibold ${
                    active ? "text-accent" : "text-muted"
                  }`}
                >
                  <Icon name={tab.icon} className="h-6 w-6" />
                  {tab.label}
                </Link>
              );
            })}
          </div>
        </nav>
      ) : null}
    </div>
  );
}
