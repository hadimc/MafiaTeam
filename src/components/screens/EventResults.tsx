"use client";

import { FactionPill, PageHeader, Panel, SeatAvatar, SectionTitle } from "@/components/ui";
import { useLang } from "@/lib/lang";
import { CopyLinkIcon } from "@/components/CopyLink";
import { displayScenarioName } from "@/lib/briefing";
import { stageName } from "@/lib/narratorCopy";
import {
  formatGameDuration,
  pickPlayerOfTheGame,
  playLabelKey,
  potgWhyKey,
  recapHighlights,
  recapTimeline,
  recapViaKey,
  type RecapAction,
  type RecapPlayer,
} from "@/lib/gameRecap";
import type { ScoreVote } from "@/lib/playerScore";
import { asFaction, gameOverview } from "@/lib/stats";
import type { ZodiacRules } from "@/lib/zodiac";

type ResultsEvent = {
  slug: string;
  title: string;
  titleEn: string;
  scenario: { name: string; nameEn: string } | null;
};

type ResultsGame = {
  currentDay: number;
  winningFaction: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  players: RecapPlayer[];
  actions: RecapAction[];
  votes: ScoreVote[];
  zodiacRules: ZodiacRules;
};

const WINNER_STYLE = {
  citizen: "border-citizen/40 bg-citizen/10 text-citizen",
  mafia: "border-mafia/40 bg-mafia/10 text-mafia",
  independent: "border-indie/40 bg-indie/10 text-indie",
} as const;

export function EventResults({ event, game }: { event: ResultsEvent; game: ResultsGame }) {
  const { lang, t, n, name, pick } = useLang();
  const winnerFaction = game.winningFaction ? asFaction(game.winningFaction) : undefined;
  const overview = gameOverview(game);
  const duration = formatGameDuration(game.startedAt, game.finishedAt, lang);
  const potg = pickPlayerOfTheGame(game.players, game.winningFaction, game.actions, {
    votes: game.votes,
    zodiacRules: game.zodiacRules,
  });
  const timeline = recapTimeline(game.actions);
  const highlights = recapHighlights(game.actions);
  const tableName = event.scenario ? displayScenarioName(event.scenario, event.slug, lang, event) : "";
  const byId = new Map(game.players.map((player) => [player.id, player]));
  const roleName = (player: RecapPlayer) => pick(player.roleName, player.roleNameEn);
  const score = (value: number) => n(value.toFixed(1));

  return (
    <div className="flex flex-1 flex-col gap-5">
      <PageHeader
        title={t("resultOverview")}
        sub={[pick(event.title, event.titleEn), tableName].filter(Boolean).join(" · ")}
        backHref={`/events/${event.slug}`}
        action={<CopyLinkIcon path={`/events/${event.slug}/results`} label={t("copyLink")} />}
      />

      {winnerFaction ? (
        <div className={`rounded-3xl border px-5 py-5 text-center ${WINNER_STYLE[winnerFaction]}`}>
          <p className="text-sm font-semibold opacity-80">{t("winner")}</p>
          <p className="mt-1 text-3xl font-bold">{t(winnerFaction)}</p>
        </div>
      ) : null}

      <div className="grid grid-cols-3 gap-2 text-center">
        <Tile label={t("daysWord")} value={n(overview.days)} />
        <Tile label={t("stillIn")} value={`${n(overview.living)}/${n(overview.seated)}`} />
        <Tile label={t("duration")} value={duration ? n(duration) : "—"} />
      </div>

      {potg ? (
        <Panel className="space-y-3">
          <p className="text-sm font-bold text-accent">{t("playerOfTheGame")}</p>
          <div className="flex items-center gap-3">
            <SeatAvatar
              name={name(potg.player.user)}
              seat={potg.player.seatNumber}
              faction={asFaction(potg.player.faction)}
              alive={potg.player.alive}
            />
            <div className="min-w-0">
              <p className="text-xl font-bold leading-snug">{name(potg.player.user)}</p>
              <p className="text-[15px] text-muted">{roleName(potg.player)}</p>
            </div>
          </div>
          <p className="text-[15px] leading-7 text-muted">{t(potgWhyKey(potg.why))}</p>
          {potg.plays.length ? (
            <ol className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-bg-elev">
              {potg.plays.map((play, index) => {
                const target = play.targetPlayerId ? byId.get(play.targetPlayerId) : undefined;
                return (
                  <li key={`${play.actionType}-${play.day}-${index}`} className="flex items-center justify-between gap-3 px-3 py-2.5">
                    <span className="min-w-0 truncate text-[15px]">
                      {t("day")} {n(play.day)} · {t(playLabelKey(play.actionType))}
                      {target && play.actionType !== "threat" ? ` ← ${name(target.user)}` : ""}
                    </span>
                    <span dir="ltr" className="shrink-0 font-semibold text-accent">
                      +{score(play.points)}
                    </span>
                  </li>
                );
              })}
            </ol>
          ) : null}
        </Panel>
      ) : null}

      <section className="space-y-2">
        <SectionTitle>{t("players")}</SectionTitle>
        <ol className="divide-y divide-line overflow-hidden rounded-3xl border border-line bg-card">
          {game.players.map((player) => {
            const faction = asFaction(player.faction);
            const won = Boolean(game.winningFaction && player.faction === game.winningFaction);
            return (
              <li key={player.id} className="flex min-h-16 items-center gap-3 px-4 py-2.5">
                <SeatAvatar name={name(player.user)} seat={player.seatNumber} faction={faction} alive={player.alive} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className={`block truncate font-semibold ${player.alive ? "" : "text-muted"}`}>{name(player.user)}</span>
                  <span className="block truncate text-sm text-muted">
                    {roleName(player)}
                    {won ? <span className="text-citizen"> · {t("won")}</span> : null}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  {faction ? <FactionPill faction={faction} /> : null}
                  <span className="text-xs text-muted">
                    {t("potgScore")} {score(potg?.scores.get(player.id)?.total ?? 0)}
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
      </section>

      {timeline.length ? (
        <section className="space-y-2">
          <SectionTitle>{t("recapTimeline")}</SectionTitle>
          <ol className="relative space-y-2 border-s-2 border-line ps-4">
            {timeline.map((row, index) => {
              const player = byId.get(row.playerId);
              return (
                <li key={`${row.day}-${row.kind}-${row.playerId}-${index}`} className="relative">
                  <span
                    className={`absolute -start-[23px] top-2 h-3 w-3 rounded-full ${row.kind === "left" ? "bg-mafia" : "bg-citizen"}`}
                  />
                  <p className="font-semibold">
                    {t("day")} {n(row.day)} · {player ? name(player.user) : row.playerId}
                  </p>
                  <p className="text-sm text-muted">
                    {row.kind === "left" ? t("recapLeft") : t("recapReturned")} · {t(recapViaKey(row.via))}
                  </p>
                </li>
              );
            })}
          </ol>
        </section>
      ) : null}

      {highlights.length ? (
        <section className="space-y-2">
          <SectionTitle>{t("keyPlays")}</SectionTitle>
          <ol className="divide-y divide-line overflow-hidden rounded-3xl border border-line bg-card">
            {highlights.map((action, index) => (
              <li key={`${action.actionType}-${action.dayNumber}-${index}`} className="px-4 py-3">
                <p className="text-xs font-semibold text-accent">
                  {stageName({ kind: action.phase?.includes("night") ? "night" : "day", n: action.dayNumber }, lang, n)}
                </p>
                <p className="text-[15px]">{pick(action.message, action.messageEn)}</p>
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col justify-between rounded-2xl border border-line bg-card px-2 py-3">
      <p className={`font-bold ${value.length > 8 ? "text-sm leading-5" : "text-lg"}`}>{value}</p>
      <p className="mt-1 text-xs text-muted">{label}</p>
    </div>
  );
}
