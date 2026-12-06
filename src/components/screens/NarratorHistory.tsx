"use client";

import { useLang } from "@/lib/lang";
import { EmptyState, PageHeader } from "@/components/ui";
import { useGameLive } from "@/lib/useGameLive";

type Entry = { id: string; dayNumber: number; phase: string; actionType: string; message: string; messageEn: string };

const NIGHT_PHASES = new Set(["night", "intro_night", "night_resolution"]);

export function NarratorHistory({ game }: { game: { id: string; actions: Entry[] } }) {
  const { t, n, pick } = useLang();
  useGameLive(game.id);

  const entries = game.actions.filter((entry) => entry.actionType !== "stage");
  const groups: { key: string; label: string; rows: Entry[] }[] = [];
  for (const entry of entries) {
    const night = NIGHT_PHASES.has(entry.phase);
    const key = `${entry.dayNumber}:${night ? "n" : "d"}`;
    const label =
      entry.dayNumber === 0
        ? night
          ? t("introNight")
          : t("introDay")
        : `${night ? t("night") : t("day")} ${n(entry.dayNumber)}`;
    const last = groups[groups.length - 1];
    if (last?.key === key) last.rows.push(entry);
    else groups.push({ key, label, rows: [entry] });
  }

  return (
    <div className="flex min-h-dvh flex-col gap-5 px-4 pb-10 pt-3">
      <PageHeader title={t("gameHistory")} backHref={`/games/${game.id}/narrator`} />
      {entries.length === 0 ? <EmptyState icon="history">{t("nothingRecordedYet")}</EmptyState> : null}
      {groups.map((group) => (
        <section key={group.key} className="space-y-2">
          <h2 className="px-1 text-sm font-bold text-muted">{group.label}</h2>
          <ol className="divide-y divide-line overflow-hidden rounded-3xl border border-line bg-card">
            {group.rows.map((entry) => (
              <li key={entry.id} className="whitespace-pre-line px-4 py-3 text-[15px] leading-7">
                {pick(entry.message, entry.messageEn)}
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
