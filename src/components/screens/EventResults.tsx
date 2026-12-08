"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, FactionPill, Icon, Note, PageHeader, Panel, SeatAvatar, SectionTitle } from "@/components/ui";
import { useLang } from "@/lib/lang";
import { CopyLinkIcon } from "@/components/CopyLink";
import { rerunAiJudgeAction } from "@/server/actions/ai";
import { displayScenarioName } from "@/lib/briefing";
import { stageName } from "@/lib/narratorCopy";
import {
  formatGameDuration,
  recapHighlights,
  recapTimeline,
  recapViaKey,
  type RecapAction,
  type RecapPlayer,
} from "@/lib/gameRecap";
import { asFaction, gameOverview, playedAs } from "@/lib/stats";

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
};

type ResultsAi = {
  gameId: string;
  /** null (never asked) | pending | stale (pending too long) | done | error */
  status: string | null;
  playerId: string | null;
  reason: string | null;
  reasonFa: string | null;
  model: string | null;
  error: string | null;
};

/** Report tools for admins and the game's narrators. Asking again is admin-only. */
type ResultsManage = { configured: boolean; canAsk: boolean; report: string };

const WINNER_STYLE = {
  citizen: "border-citizen/40 bg-citizen/10 text-citizen",
  mafia: "border-mafia/40 bg-mafia/10 text-mafia",
  independent: "border-indie/40 bg-indie/10 text-indie",
} as const;

export function EventResults({
  event,
  game,
  ai,
  manage,
}: {
  event: ResultsEvent;
  game: ResultsGame;
  ai: ResultsAi;
  manage: ResultsManage | null;
}) {
  const { lang, t, n, name, pick } = useLang();
  const router = useRouter();
  const thinking = ai.status === "pending";
  useEffect(() => {
    if (!thinking) return;
    const id = window.setInterval(() => router.refresh(), 4000);
    return () => window.clearInterval(id);
  }, [thinking, router]);
  const winnerFaction = game.winningFaction ? asFaction(game.winningFaction) : undefined;
  const overview = gameOverview(game);
  const duration = formatGameDuration(game.startedAt, game.finishedAt, lang);
  const timeline = recapTimeline(game.actions);
  const highlights = recapHighlights(game.actions);
  const tableName = event.scenario ? displayScenarioName(event.scenario, event.slug, lang, event) : "";
  const byId = new Map(game.players.map((player) => [player.id, player]));
  const roleName = (player: RecapPlayer) => pick(player.roleName, player.roleNameEn);
  const aiPlayer = ai.status === "done" && ai.playerId ? byId.get(ai.playerId) : undefined;
  const aiReason = lang === "fa" ? ai.reasonFa || ai.reason : ai.reason || ai.reasonFa;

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

      {aiPlayer ? (
        <Panel className="space-y-3 border-accent/40">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-bold text-accent">{t("playerOfTheGame")}</p>
            <span className="inline-flex items-center gap-1 rounded-full border border-accent/30 bg-accent/10 px-2.5 py-0.5 text-xs font-semibold text-accent">
              <Icon name="star" className="h-3.5 w-3.5" />
              {t("aiBadge")}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <SeatAvatar
              name={name(aiPlayer.user)}
              seat={aiPlayer.seatNumber}
              faction={asFaction(aiPlayer.faction)}
              alive={aiPlayer.alive}
            />
            <div className="min-w-0">
              <p className="text-xl font-bold leading-snug">{name(aiPlayer.user)}</p>
              <p className="text-[15px] text-muted">{roleName(aiPlayer)}</p>
            </div>
          </div>
          {aiReason ? (
            <p dir="auto" className="text-[15px] leading-7">
              {aiReason}
            </p>
          ) : null}
          {ai.model ? (
            <p className="text-xs text-muted">
              <span dir="ltr">{ai.model}</span>
            </p>
          ) : null}
        </Panel>
      ) : thinking ? (
        <Panel className="flex items-center gap-3">
          <span className="h-3 w-3 shrink-0 animate-pulse rounded-full bg-accent" />
          <p className="text-[15px] text-muted">{t("aiThinking")}</p>
        </Panel>
      ) : null}

      {manage ? <AiTools ai={ai} manage={manage} /> : null}

      <section className="space-y-2">
        <SectionTitle>{t("players")}</SectionTitle>
        <ol className="divide-y divide-line overflow-hidden rounded-3xl border border-line bg-card">
          {game.players.map((player) => {
            const card = playedAs(player.id, game.players, game.actions);
            const faction = asFaction(card.faction);
            const won = Boolean(game.winningFaction && card.faction === game.winningFaction);
            const label = pick(card.roleName || player.roleName, card.roleNameEn || player.roleNameEn);
            return (
              <li key={player.id} className="flex min-h-16 items-center gap-3 px-4 py-2.5">
                <SeatAvatar name={name(player.user)} seat={player.seatNumber} faction={faction} alive={player.alive} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className={`block truncate font-semibold ${player.alive ? "" : "text-muted"}`}>{name(player.user)}</span>
                  <span className="block truncate text-sm text-muted">
                    {label}
                    {won ? <span className="text-citizen"> · {t("won")}</span> : null}
                  </span>
                </span>
                {faction ? <FactionPill faction={faction} /> : null}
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

function AiTools({ ai, manage }: { ai: ResultsAi; manage: ResultsManage }) {
  const { t } = useLang();
  const router = useRouter();
  const [asking, startAsk] = useTransition();
  const [notConfigured, setNotConfigured] = useState(false);
  const [copied, setCopied] = useState(false);
  const failed = ai.status === "error" || ai.status === "stale";

  return (
    <section className="space-y-2">
      {failed ? (
        <Note tone="danger" title={t("aiFailed")}>
          {ai.error ? (
            <span dir="ltr" className="block break-words text-start text-sm">
              {ai.error}
            </span>
          ) : null}
        </Note>
      ) : null}
      {manage.canAsk && (!manage.configured || notConfigured) ? (
        <p className="px-1 text-sm text-muted">{t("aiNotConfigured")}</p>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        {manage.canAsk && manage.configured ? (
          <Button
            variant="secondary"
            size="sm"
            className="col-span-2"
            disabled={asking || ai.status === "pending"}
            onClick={() =>
              startAsk(async () => {
                const result = await rerunAiJudgeAction(ai.gameId);
                setNotConfigured("error" in result && result.error === "notConfigured");
                router.refresh();
              })
            }
          >
            <Icon name="star" className="h-4 w-4" />
            {ai.status ? t("aiAskAgain") : t("aiAsk")}
          </Button>
        ) : null}
        <Button
          variant="secondary"
          size="sm"
          onClick={async () => {
            await navigator.clipboard.writeText(manage.report);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1500);
          }}
        >
          <Icon name={copied ? "check" : "copy"} className="h-4 w-4" />
          {copied ? t("copied") : t("aiCopyReport")}
        </Button>
        <a
          href={`/games/${ai.gameId}/report`}
          target="_blank"
          rel="noopener"
          className="flex min-h-10 w-full items-center justify-center gap-2 rounded-2xl border border-line bg-raised px-4 text-sm font-semibold text-ink transition active:scale-[0.98]"
        >
          <Icon name="book" className="h-4 w-4" />
          {t("aiOpenReport")}
        </a>
      </div>
    </section>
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
