"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLang } from "@/lib/lang";
import { formatWhen } from "@/lib/i18n";
import {
  Button,
  EmptyState,
  FactionPill,
  Icon,
  ListGroup,
  ListRow,
  PageHeader,
  Panel,
  SeatAvatar,
  SectionTitle,
  Segmented,
  StatusPill,
} from "@/components/ui";
import type { SessionUser } from "@/lib/auth";
import { joinEventAction, leaveEventAction } from "@/server/actions/events";
import { pullDashboardAction } from "@/server/actions/live";
import { useLivePull } from "@/lib/live";
import {
  asFaction,
  eventLane,
  gameOverview,
  isJoinable,
  rolesDealt,
  sortRankings,
  winRatio,
  type RankingSort,
  type SideWins,
} from "@/lib/stats";

type Person = { displayName: string; displayNameEn: string };

type GameSummary = {
  id: string;
  status: string;
  currentDay: number;
  winningFaction: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  players: {
    userId: string;
    roleKey: string;
    roleName: string;
    roleNameEn: string;
    roleDescription: string;
    roleDescriptionEn: string;
    faction: string;
    alive: boolean;
  }[];
};

type EventCard = {
  id: string;
  slug: string;
  title: string;
  titleEn: string;
  date: string;
  location: string;
  locationEn: string;
  status: string;
  narrators: { userId: string; user: Person }[];
  registrations: { userId: string }[];
  games: GameSummary[];
};

type PlayerRecord = {
  userId: string;
  name: string;
  nameFa: string;
  played: number;
  wins: number;
  winsBySide: SideWins;
};

export function DashboardView({
  user,
  events,
  stats,
}: {
  user: SessionUser;
  events: EventCard[];
  stats: {
    nights: number;
    clubWins: SideWins;
    me: PlayerRecord;
    table: PlayerRecord[];
  };
}) {
  const { t, n, name } = useLang();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [recordView, setRecordView] = useState<"me" | "club">("me");
  const pull = useCallback((seen: string) => pullDashboardAction(seen), []);
  useLivePull(pull, true);

  const upcoming = events
    .filter((event) => eventLane(event.status) !== "past")
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  const pastCount = events.filter((event) => eventLane(event.status) === "past").length;
  const myRank = stats.table.findIndex((row) => row.userId === user.id) + 1;

  const myCard = upcoming
    .flatMap((event) => event.games.map((game) => ({ event, game })))
    .find(({ game }) => game.players.some((player) => player.userId === user.id));

  useEffect(() => {
    if (!myCard) return;
    const key = `mafia-card-${myCard.game.id}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    router.push(`/games/${myCard.game.id}/role`);
  }, [myCard, router]);

  async function run(eventId: string, task: () => Promise<unknown>) {
    setBusy(eventId);
    await task();
    setBusy(null);
    router.refresh();
  }

  const sides = recordView === "club" ? stats.clubWins : stats.me.winsBySide;

  return (
    <div className="flex flex-1 flex-col gap-6">
      <header className="pt-3">
        <p className="text-[15px] text-muted">{t("hello")}</p>
        <h1 className="text-[28px] font-bold leading-10">{name(user)}</h1>
      </header>

      <section className="space-y-3">
        <SectionTitle>{t("tonight")}</SectionTitle>
        {upcoming.length === 0 ? <EmptyState icon="calendar">{t("noNewEvent")}</EmptyState> : null}
        {upcoming.map((event) => (
          <TonightCard
            key={event.id}
            event={event}
            userId={user.id}
            busy={busy === event.id}
            onJoin={() => run(event.id, () => joinEventAction(event.id))}
            onLeave={() => run(event.id, () => leaveEventAction(event.id))}
          />
        ))}
      </section>

      <section className="space-y-3">
        <SectionTitle>{t("records")}</SectionTitle>
        <Segmented
          value={recordView}
          onChange={setRecordView}
          options={[
            { value: "me", label: t("myRecord") },
            { value: "club", label: t("club") },
          ]}
        />
        <div className="grid grid-cols-2 gap-2">
          <Stat
            label={recordView === "club" ? t("gamesPlayed") : t("winsOverGames")}
            value={recordView === "club" ? n(stats.nights) : `${n(stats.me.wins)} / ${n(stats.me.played)}`}
          />
          <Stat label={t("townWins")} value={n(sides.citizen)} tone="text-citizen" />
          <Stat label={t("mafiaWins")} value={n(sides.mafia)} tone="text-mafia" />
          <Stat label={t("independentWins")} value={n(sides.independent)} tone="text-indie" />
        </div>
      </section>

      <ListGroup>
        <ListRow
          href="/rankings"
          icon="trophy"
          label={t("rankings")}
          hint={myRank ? `${t("yourRank")}: ${n(myRank)}` : undefined}
        />
        <ListRow
          href="/past"
          icon="history"
          label={t("pastEvents")}
          hint={pastCount ? `${n(pastCount)} ${t("gamesWord")}` : t("noPastNights")}
        />
        <ListRow href="/rules" icon="book" label={t("houseRules")} />
        {user.isGroupAdmin ? <ListRow href="/admin/events" icon="plus" label={t("hostNight")} /> : null}
      </ListGroup>
    </div>
  );
}

function TonightCard({
  event,
  userId,
  busy,
  onJoin,
  onLeave,
}: {
  event: EventCard;
  userId: string;
  busy: boolean;
  onJoin: () => void;
  onLeave: () => void;
}) {
  const { t, n, pick, lang } = useLang();
  const joined = event.registrations.some((row) => row.userId === userId);
  const isNarrator = event.narrators.some((row) => row.userId === userId);
  const game = event.games[0];
  const live = eventLane(event.status) === "live";
  const dealt = rolesDealt(event.status);
  const players = Math.max(event.registrations.length - event.narrators.length, 0);
  const myRole = game?.players.some((player) => player.userId === userId);

  let main: React.ReactNode;
  if (isNarrator && live && game) {
    main = (
      <Button size="lg" href={`/games/${game.id}/narrator`}>
        <Icon name="play" className="h-5 w-5" />
        {t("continueNarrating")}
      </Button>
    );
  } else if (isNarrator) {
    main = (
      <Button size="lg" href={`/events/${event.slug}`}>
        {t("openSetup")}
      </Button>
    );
  } else if (myRole && game && dealt) {
    main = (
      <Button size="lg" href={`/games/${game.id}/role`}>
        <Icon name="eye" className="h-5 w-5" />
        {t("seeMyRole")}
      </Button>
    );
  } else if (!joined && isJoinable(event.status)) {
    main = (
      <Button size="lg" onClick={onJoin} disabled={busy}>
        {t("imComing")}
      </Button>
    );
  } else {
    main = (
      <Button size="lg" variant="secondary" href={`/events/${event.slug}`}>
        {t("openEvent")}
      </Button>
    );
  }

  return (
    <Panel className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-xl font-bold leading-8">{pick(event.title, event.titleEn)}</h3>
          <p className="mt-1 flex items-center gap-1.5 text-[15px] text-muted">
            <Icon name="calendar" className="h-4 w-4 shrink-0" />
            {formatWhen(event.date, lang)}
          </p>
          {pick(event.location, event.locationEn) ? (
            <p className="mt-0.5 flex items-center gap-1.5 text-[15px] text-muted">
              <Icon name="pin" className="h-4 w-4 shrink-0" />
              {pick(event.location, event.locationEn)}
            </p>
          ) : null}
        </div>
        <StatusPill tone={live ? "live" : "accent"}>{live ? t("inPlay") : t("comingUp")}</StatusPill>
      </div>
      <p className="text-[15px]">
        {n(players)} {t("playersWord")}
        {isNarrator ? <span className="text-accent"> · {t("youAreNarrator")}</span> : null}
        {!isNarrator && joined ? <span className="text-citizen"> · {t("youAreIn")}</span> : null}
      </p>
      <div className="space-y-2">
        {main}
        <div className="flex items-center justify-between gap-3 px-1">
          <Button variant="quiet" size="sm" href={`/events/${event.slug}`} className="w-auto px-0">
            {t("eventDetails")}
          </Button>
          {joined && !isNarrator && isJoinable(event.status) ? (
            <Button variant="quiet" size="sm" onClick={onLeave} disabled={busy} className="w-auto px-0 text-muted">
              {t("cantCome")}
            </Button>
          ) : null}
        </div>
      </div>
    </Panel>
  );
}

function Stat({ label, value, tone = "text-ink" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-2xl border border-line bg-card px-4 py-3">
      <p className={`text-2xl font-bold ${tone}`}>{value}</p>
      <p className="text-sm text-muted">{label}</p>
    </div>
  );
}

export function RankingsView({ userId, table }: { userId: string; table: PlayerRecord[] }) {
  const { t, n, fa } = useLang();
  const [sort, setSort] = useState<RankingSort>("ratio");
  const ranked = sortRankings(table, sort);
  return (
    <div className="flex flex-1 flex-col gap-4">
      <PageHeader title={t("rankings")} sub={sort === "ratio" ? t("rankingsSub") : t("rankingsSubWins")} />
      {table.length === 0 ? <EmptyState icon="trophy">{t("noPastNights")}</EmptyState> : null}
      {table.length ? (
        <>
          <Segmented
            value={sort}
            onChange={setSort}
            options={[
              { value: "ratio", label: t("rankingByRatio") },
              { value: "wins", label: t("rankingByWins") },
            ]}
          />
          <ol className="divide-y divide-line overflow-hidden rounded-3xl border border-line bg-card">
            {ranked.map((row, i) => {
              const label = (fa ? row.nameFa : row.name) || row.name;
              const mine = row.userId === userId;
              const ratio = Math.round(winRatio(row) * 100);
              return (
                <li key={row.userId} className={`flex min-h-16 items-center gap-3 px-4 py-2.5 ${mine ? "bg-accent/10" : ""}`}>
                  <span
                    className={`w-7 shrink-0 text-center text-lg font-bold ${i < 3 ? "text-accent" : "text-muted"}`}
                  >
                    {n(i + 1)}
                  </span>
                  <SeatAvatar name={label} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{label}</span>
                    <span className="block text-sm text-muted">
                      {n(row.wins)} / {n(row.played)} {t("gamesWord")}
                    </span>
                  </span>
                  <span className="shrink-0 text-end">
                    <span className="block text-lg font-bold">{sort === "ratio" ? `${n(ratio)}%` : n(row.wins)}</span>
                    <span className="block text-xs text-muted">{sort === "ratio" ? t("winRate") : t("wins")}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        </>
      ) : null}
    </div>
  );
}

export function PastEventsView({ events }: { events: EventCard[] }) {
  const { t, n, pick, lang } = useLang();
  const past = events
    .filter((event) => eventLane(event.status) === "past")
    .slice()
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return (
    <div className="flex flex-1 flex-col gap-4">
      <PageHeader title={t("pastEvents")} backHref="/dashboard" />
      {past.length === 0 ? <EmptyState icon="history">{t("noPastNights")}</EmptyState> : null}
      {past.length ? (
        <ListGroup>
          {past.map((event) => {
            const game = event.games[0];
            const faction = game?.winningFaction ? asFaction(game.winningFaction) : undefined;
            const overview = game ? gameOverview(game) : null;
            return (
              <ListRow
                key={event.id}
                href={`/events/${event.slug}/results`}
                label={pick(event.title, event.titleEn)}
                hint={
                  <>
                    {formatWhen(event.date, lang)}
                    {overview ? ` · ${n(overview.days)} ${t("daysWord")}` : ""}
                  </>
                }
                trailing={faction ? <FactionPill faction={faction} /> : undefined}
              />
            );
          })}
        </ListGroup>
      ) : null}
    </div>
  );
}
