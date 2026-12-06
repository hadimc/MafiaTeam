"use client";

import { useLang } from "@/lib/lang";
import type { EndSuggestion } from "@/lib/endgame";
import type { Msg } from "@/lib/i18n";
import { Button, Icon, ListGroup, ListRow } from "@/components/ui";
import type { Faction, Game } from "./types";

export function winsLabel(faction: Faction): Msg {
  return faction === "citizen" ? "townWins" : faction === "mafia" ? "mafiaWins" : "independentWins";
}

/** Shown at the start of a day when the club's end rules say the game may be over. */
export function EndSuggestionCard({
  suggestion,
  onEnd,
  onDismiss,
}: {
  suggestion: EndSuggestion;
  onEnd: (faction: Faction) => void;
  onDismiss: () => void;
}) {
  const { t, n, lang } = useLang();
  let reason: string;
  if (suggestion.kind === "chaos") {
    const third = t(suggestion.third);
    reason =
      lang === "fa"
        ? `دو شهروند و یک ${third} مانده‌اند. اگر دو شهروند با هم دست بدهند شهر برنده است؛ وگرنه ${third} برنده است.`
        : `Two citizens and one ${third} are left. If the two citizens shake hands, the town wins; otherwise ${third} wins.`;
  } else if (suggestion.rule === "townOnly") {
    reason = t("endTownOnly");
  } else if (suggestion.rule === "independent") {
    reason = t("endIndependent");
  } else {
    reason =
      lang === "fa"
        ? `${n(suggestion.mafia)} مافیا و ${n(suggestion.citizen)} شهروند مانده‌اند. تعداد مافیا کمتر از شهروندها نیست، پس مافیا برنده است.`
        : `${suggestion.mafia} Mafia and ${suggestion.citizen} Citizens are left. Mafia is not outnumbered, so Mafia wins.`;
  }
  return (
    <div className="space-y-3 rounded-3xl border border-warn/40 bg-warn/10 p-4">
      <p className="flex items-center gap-2 text-lg font-bold">
        <Icon name="flag" className="h-5 w-5 text-warn" />
        {suggestion.kind === "chaos" ? t("chaos") : t("endSuggestTitle")}
      </p>
      <p className="text-[15px] leading-7">{reason}</p>
      {suggestion.kind === "chaos" ? (
        <div className="grid gap-2">
          <Button onClick={() => onEnd("citizen")}>{t("chaosShook")}</Button>
          <Button variant="secondary" onClick={() => onEnd(suggestion.third)}>
            {t("chaosNoShake")} {t(winsLabel(suggestion.third))}
          </Button>
        </div>
      ) : (
        <Button onClick={() => onEnd(suggestion.faction)}>
          {t("endWithWinner")} {t(winsLabel(suggestion.faction))}
        </Button>
      )}
      <Button variant="quiet" onClick={onDismiss}>
        {t("keepPlaying")}
      </Button>
    </div>
  );
}

const WINNER_TONE: Record<Faction, string> = {
  citizen: "border-citizen/40 bg-citizen/10 text-citizen",
  mafia: "border-mafia/40 bg-mafia/10 text-mafia",
  independent: "border-indie/40 bg-indie/10 text-indie",
};

/** Replaces the steps once the game has a winner. */
export function GameOverPanel({
  game,
  onChangeWinner,
  onReopen,
  onClose,
}: {
  game: Game;
  onChangeWinner: () => void;
  onReopen: () => void;
  onClose: () => void;
}) {
  const { t } = useLang();
  const faction = game.winningFaction as Faction | null;
  const finished = game.status === "finished";
  return (
    <div className="space-y-4">
      <div className={`rounded-3xl border px-5 py-7 text-center ${faction ? WINNER_TONE[faction] : "border-line bg-card"}`}>
        <Icon name="trophy" className="mx-auto h-12 w-12" />
        <p className="mt-3 text-sm font-semibold text-muted">{t("gameClosed")}</p>
        <p className="mt-1 text-3xl font-bold leading-10">{faction ? t(winsLabel(faction)) : "—"}</p>
        {finished ? <p className="mt-2 text-[15px] text-muted">{t("gameClosedHint")}</p> : null}
      </div>
      {finished ? (
        <Button size="lg" href={`/events/${game.event.slug}/results`}>
          {t("resultOverview")}
        </Button>
      ) : (
        <Button size="lg" onClick={onClose}>
          {t("closeGame")}
        </Button>
      )}
      <ListGroup>
        <ListRow icon="history" label={t("gameHistory")} href={`/games/${game.id}/narrator/history`} />
        <ListRow icon="calendar" label={t("eventPage")} href={`/events/${game.event.slug}`} />
        <ListRow icon="flag" label={t("changeWinner")} onClick={onChangeWinner} />
        {finished ? <ListRow icon="undo" label={t("reopenGame")} onClick={onReopen} /> : null}
        <ListRow icon="home" label={t("backHome")} href="/dashboard" />
      </ListGroup>
    </div>
  );
}
