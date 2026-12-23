"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLang } from "@/lib/lang";
import { formatWhen } from "@/lib/i18n";
import {
  Button,
  Icon,
  ListGroup,
  ListRow,
  Note,
  PageHeader,
  Panel,
  Sheet,
  StatusPill,
} from "@/components/ui";
import { RoleSteppers } from "@/components/RoleSteppers";
import { RoleReveal } from "@/components/screens/RoleReveal";
import { AddPlayerForm, AvatarStack, Roster, type ClubMember } from "@/components/screens/Roster";
import { CopyLinkIcon, ShareJoinLink } from "@/components/CopyLink";
import { displayScenarioName } from "@/lib/briefing";
import type { SessionUser } from "@/lib/auth";
import { DEALABLE_ROLES, maxQuantity, playerCount, scenariosMatchingPlayerCount } from "@/lib/catalog";
import { parseConfig } from "@/engine";
import { zodiacRulesFromConfig, zodiacRulesFromSnapshot, type ZodiacRules } from "@/lib/zodiac";
import { roleCardCopy } from "@/lib/roleCard";
import { ZodiacRulesFields } from "@/components/ZodiacRulesFields";
import { MAX_NARRATORS, splitRoster } from "@/lib/roster";
import { useLivePull } from "@/lib/live";
import {
  finalizeScenarioAction,
  joinEventAction,
  leaveEventAction,
  removePlayerFromEventAction,
  reopenScenarioAction,
  selectScenarioAction,
  setZodiacRulesAction,
  switchSeatAction,
} from "@/server/actions/events";
import { dealRolesAction, closeGameAction, endGameAction, resetGameAction } from "@/server/actions/games";
import { pullEventAction } from "@/server/actions/live";
import { asFaction, canDeal, eventLane, eventStatusKey, hasFinalizedScenario, isJoinable, isRosterOpen } from "@/lib/stats";
import { SeatArrange } from "@/components/screens/SeatArrange";
import { SeatTable, TableCenter } from "@/components/narrator/SeatTable";

type Person = { displayName: string; displayNameEn: string };

type EventPayload = {
  id: string;
  slug: string;
  title: string;
  titleEn: string;
  date: string;
  location: string;
  locationEn: string;
  status: string;
  scenarioId: string | null;
  createdById: string;
  narrators: { userId: string; user: { id: string } & Person }[];
  scenario: {
    id: string;
    name: string;
    nameEn: string;
    attendeeCount: number;
    supportedPlayerCount: number;
    active?: boolean;
    configuration?: string;
    roles?: { key: string; quantity: number }[];
  } | null;
  registrations: {
    userId: string;
    narratorVolunteer: boolean;
    seatNumber?: number | null;
    user: { id: string; username: string } & Person;
  }[];
  games: {
    id: string;
    status: string;
    currentDay: number;
    winningFaction: string | null;
    startedAt: string | null;
    finishedAt: string | null;
    scenarioSnapshot?: string;
    players: {
      id: string;
      userId: string;
      seatNumber: number;
      roleKey: string;
      roleName: string;
      roleNameEn: string;
      roleDescription: string;
      roleDescriptionEn: string;
      faction: string;
      alive: boolean;
      revealedAt?: string | null;
      user: Person;
    }[];
  }[];
};

type ScenarioOption = {
  id: string;
  name: string;
  nameEn: string;
  attendeeCount: number;
  narratorCount: number;
  supportedPlayerCount: number;
  active: boolean;
  configuration?: string;
  roles: { key: string; quantity: number }[];
};

function qtyFrom(scenario?: { roles?: { key: string; quantity: number }[] }) {
  const qty: Record<string, number> = {};
  for (const role of DEALABLE_ROLES) qty[role.key] = 0;
  if (!scenario?.roles) return qty;
  for (const role of scenario.roles) qty[role.key] = role.quantity;
  return qty;
}

export function EventView({
  user,
  event,
  scenarios,
  members = [],
}: {
  user: SessionUser;
  event: EventPayload;
  scenarios: ScenarioOption[];
  members?: ClubMember[];
}) {
  const { t, n, pick, lang } = useLang();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [scenarioId, setScenarioId] = useState(event.scenarioId ?? "");
  const [qty, setQty] = useState(() => qtyFrom(scenarios.find((s) => s.id === event.scenarioId)));
  const [zodiac, setZodiac] = useState<ZodiacRules>(() =>
    zodiacRulesFromConfig(parseConfig(event.scenario?.configuration || "{}")),
  );
  const [rolesOpen, setRolesOpen] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);
  const [sheet, setSheet] = useState<null | "more" | "end" | "reset" | "reopen">(null);
  const syncKey = `${event.scenarioId ?? ""}:${event.status}`;
  const [synced, setSynced] = useState(syncKey);
  if (synced !== syncKey) {
    setSynced(syncKey);
    setScenarioId(event.scenarioId ?? "");
    setQty(qtyFrom(event.scenario ?? scenarios.find((s) => s.id === event.scenarioId)));
    setZodiac(zodiacRulesFromConfig(parseConfig(event.scenario?.configuration || "{}")));
  }

  const pull = useCallback((seen: string) => pullEventAction(event.id, seen), [event.id]);
  useLivePull(pull, eventLane(event.status) !== "past");

  const registered = event.registrations.some((r) => r.userId === user.id);
  const amNarrator = event.narrators.some((row) => row.userId === user.id);
  const manage = amNarrator || user.isGroupAdmin;
  const { narrators, players } = splitRoster(event.registrations, event);
  const game = event.games[0];
  const gameId = game?.id;
  const past = eventLane(event.status) === "past";
  const live = eventLane(event.status) === "live";
  const setup = !past && !live;
  const noNarrator = narrators.length === 0 && setup && event.status !== "roles_assigned";
  const joinable = isJoinable(event.status) || noNarrator;
  const rosterOpen = isRosterOpen(event.status) || noNarrator;
  const dealtCards = event.status === "roles_assigned" || live;
  const winner = game?.winningFaction as "citizen" | "mafia" | "independent" | undefined | null;
  const dealt = playerCount(qty);
  const mine = game?.players.find((player) => player.userId === user.id);
  const catalog = scenarios.filter((s) => s.active);
  const matching = scenariosMatchingPlayerCount(catalog, players.length);
  const catalogPicker = matching.length ? matching : catalog;
  // After deal→reset the night clone stays selected; keep it visible in the picker.
  const linkedNight =
    scenarios.find((s) => s.id === scenarioId && !s.active) ??
    (event.scenario && event.scenario.active === false && event.scenario.id === scenarioId
      ? {
          id: event.scenario.id,
          name: event.scenario.name,
          nameEn: event.scenario.nameEn,
          attendeeCount: event.scenario.attendeeCount,
          narratorCount: 0,
          supportedPlayerCount: event.scenario.supportedPlayerCount,
          active: false,
          configuration: event.scenario.configuration,
          roles: event.scenario.roles ?? [],
        }
      : null);
  const picker =
    linkedNight && !catalogPicker.some((s) => s.id === linkedNight.id)
      ? [linkedNight as ScenarioOption, ...catalogPicker]
      : catalogPicker;
  const finalized = hasFinalizedScenario(event.status);
  const scenarioLabel = event.scenario ? displayScenarioName(event.scenario, event.slug, lang, event) : "";

  const hasCard = Boolean(mine);
  useEffect(() => {
    if (!hasCard || !gameId) return;
    const key = `mafia-card-${gameId}`;
    if (sessionStorage.getItem(key)) return;
    const frame = requestAnimationFrame(() => {
      sessionStorage.setItem(key, "1");
      setCardOpen(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [hasCard, gameId]);

  async function deal() {
    setError(null);
    const result = await dealRolesAction(event.id);
    if (result?.error === "count") {
      setError(`${t("countMismatch")} (${n(result.actual ?? 0)}/${n(result.expected ?? 0)})`);
      return;
    }
    if (result?.error === "max") setError(t("maxNarrators"));
    if (result?.error === "not_final") setError(t("finalizeScenario"));
    if (result?.gameId) router.refresh();
  }

  async function pickScenario(id: string) {
    const picked = scenarios.find((s) => s.id === id) ?? catalog.find((s) => s.id === id);
    setScenarioId(id);
    setQty(qtyFrom(picked));
    setZodiac(zodiacRulesFromConfig(parseConfig(picked?.configuration || "{}")));
    setError(null);
    await selectScenarioAction(event.id, id);
  }

  async function finalize(formData: FormData) {
    setError(null);
    formData.set("scenarioId", scenarioId);
    const result = await finalizeScenarioAction(event.id, formData);
    if (result?.error === "count") setError(`${t("seatedVsDealt")} (${n(result.actual ?? 0)}/${n(result.expected ?? 0)})`);
    else if (result?.error === "incomplete") setError(t("scenario"));
    else if (result?.error === "max") setError(t("maxNarrators"));
    else if (result?.error === "locked") setError(t("seatsLocked"));
    else if (result?.error === "save" || result?.error === "forbidden") setError(t("tryAgain"));
    router.refresh();
  }

  async function switchSeat() {
    setError(null);
    const result = await switchSeatAction(event.id);
    if (result?.error === "max") setError(t("maxNarrators"));
    if (result?.error === "locked") setError(t("seatsLocked"));
    router.refresh();
  }

  async function reopen() {
    setError(null);
    setSheet(null);
    await reopenScenarioAction(event.id);
    router.refresh();
  }

  const statusLabel = t(eventStatusKey(event.status));

  const seenCount = game?.players.filter((player) => player.revealedAt).length ?? 0;
  const location = pick(event.location, event.locationEn);
  const showMore = user.isGroupAdmin || amNarrator;

  return (
    <div className="flex flex-1 flex-col gap-5">
      <PageHeader
        title={pick(event.title, event.titleEn)}
        sub={
          <>
            {formatWhen(event.date, lang)}
            {location ? ` · ${location}` : ""}
          </>
        }
        backHref="/dashboard"
        action={
          showMore ? (
            <button
              type="button"
              onClick={() => setSheet("more")}
              aria-label={t("more")}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-raised"
            >
              <Icon name="more" className="h-5 w-5" />
            </button>
          ) : undefined
        }
      />
      <div className="-mt-2 flex flex-wrap items-center gap-2">
        <StatusPill tone={live ? "live" : past ? "muted" : "accent"}>{statusLabel}</StatusPill>
        {amNarrator ? <StatusPill tone="muted">{t("youAreNarrator")}</StatusPill> : null}
      </div>

      {!amNarrator ? (
        <PlayerPanel
          registered={registered}
          joinable={setup && joinable}
          past={past}
          hasRole={Boolean(mine)}
          onShowRole={() => setCardOpen(true)}
          onJoin={() => void joinEventAction(event.id)}
          onLeave={() => void leaveEventAction(event.id)}
          onNarrate={() => void switchSeat()}
        />
      ) : null}

      {manage && !past ? (
        <section className="space-y-3">
          <SetupStep
            index={1}
            title={t("stepPlayers")}
            done={players.length > 0 && narrators.length > 0 && !rosterOpen}
            summary={`${n(players.length)} ${t("playersWord")} · ${n(narrators.length)} ${t("narrator")}`}
            open={rosterOpen}
          >
            {narrators.length === 0 ? <Note tone="warn">{t("needNarrator")}</Note> : null}
            <Roster
              title={`${t("narrators")} · ${n(narrators.length)}/${n(MAX_NARRATORS)}`}
              people={narrators}
              me={user.id}
              seat="narrator"
              canSwitch={rosterOpen && registered}
              onSwitch={switchSeat}
              onRemove={user.isGroupAdmin && rosterOpen ? (id) => void removePlayerFromEventAction(event.id, id) : undefined}
            />
            <Roster
              title={`${t("players")} · ${n(players.length)}`}
              people={players}
              me={user.id}
              seat="player"
              canSwitch={rosterOpen && registered}
              onSwitch={switchSeat}
              onRemove={user.isGroupAdmin && rosterOpen ? (id) => void removePlayerFromEventAction(event.id, id) : undefined}
            />
            {user.isGroupAdmin && rosterOpen ? (
              <AddPlayerForm eventId={event.id} members={members} registeredIds={event.registrations.map((row) => row.userId)} />
            ) : null}
            {user.isGroupAdmin && rosterOpen ? <ShareJoinLink slug={event.slug} /> : null}
            {amNarrator && rosterOpen ? (
              <Button variant="quiet" size="sm" onClick={() => void leaveEventAction(event.id)}>
                {t("cantCome")}
              </Button>
            ) : null}
          </SetupStep>

          <SetupStep
            index={2}
            title={t("stepScenario")}
            done={finalized}
            summary={finalized ? `${scenarioLabel} · ${n(players.length)} ${t("playersWord")}` : t("stepScenarioHint")}
            open={rosterOpen || canDeal(event.status)}
          >
            {rosterOpen ? (
              <form action={finalize} className="space-y-3">
                <p className="px-1 text-[15px] text-muted">
                  {matching.length ? t("matchingScenarios") : t("noMatchScenarios")}
                </p>
                <div className="space-y-2">
                  {picker.map((scenario) => {
                    const selected = scenario.id === scenarioId;
                    return (
                      <button
                        key={scenario.id}
                        type="button"
                        onClick={() => void pickScenario(scenario.id)}
                        className={`flex min-h-16 w-full items-center gap-3 rounded-2xl border px-4 py-3 text-start ${
                          selected ? "border-accent bg-accent/10" : "border-line bg-bg-elev"
                        }`}
                      >
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${
                            selected ? "border-accent bg-accent text-accent-ink" : "border-line"
                          }`}
                        >
                          {selected ? <Icon name="check" className="h-4 w-4" /> : null}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold">{displayScenarioName(scenario, event.slug, lang, event)}</span>
                          <span className="block text-sm text-muted">
                            {t("forPlayers")} {n(scenario.supportedPlayerCount)} {t("playersWord")}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
                {scenarioId ? (
                  <>
                    <div
                      className={`flex items-center justify-between gap-3 rounded-2xl px-4 py-3 ${
                        dealt === players.length ? "bg-citizen/10 text-citizen" : "bg-warn/10 text-warn"
                      }`}
                    >
                      <span className="text-[15px] font-semibold">
                        {n(dealt)} {t("rolesWord")} · {n(players.length)} {t("playersWord")}
                      </span>
                      <Icon name={dealt === players.length ? "check" : "x"} className="h-5 w-5" />
                    </div>
                    <button
                      type="button"
                      onClick={() => setRolesOpen((open) => !open)}
                      className="flex w-full items-center justify-between rounded-2xl border border-line px-4 py-3 text-[15px] font-semibold"
                    >
                      {t("adjustRoles")}
                      <Icon name="chevron" className={`h-5 w-5 transition ${rolesOpen ? "rotate-90" : "rtl:-scale-x-100"}`} />
                    </button>
                    <div hidden={!rolesOpen}>
                      <RoleSteppers
                        qty={qty}
                        onChange={(key, next) =>
                          setQty((current) => ({ ...current, [key]: Math.min(maxQuantity(key), Math.max(0, next)) }))
                        }
                      />
                    </div>
                    <ZodiacRulesFields qty={qty} value={zodiac} onChange={setZodiac} />
                  </>
                ) : null}
                {error ? <Note tone="danger">{error}</Note> : null}
                <Button
                  type="submit"
                  size="lg"
                  disabled={!scenarioId || dealt !== players.length || narrators.length < 1}
                >
                  {t("finalizeScenario")}
                </Button>
              </form>
            ) : canDeal(event.status) ? (
              <>
                <ZodiacRulesFields
                  qty={qty}
                  value={zodiac}
                  onChange={(next) => {
                    setZodiac(next);
                    const data = new FormData();
                    data.set("zodiacMortality", next.mortality);
                    data.set("zodiacShootNights", next.shootNights);
                    data.set("zodiacCursedRole", next.cursedRole ?? "");
                    void setZodiacRulesAction(event.id, data);
                  }}
                />
                <Button variant="quiet" size="sm" onClick={() => void reopen()}>
                  {t("changeScenario")}
                </Button>
              </>
            ) : null}
          </SetupStep>

          <SetupStep
            index={3}
            title={t("stepDeal")}
            done={dealtCards}
            summary={
              dealtCards && game
                ? `${n(seenCount)} ${t("of")} ${n(game.players.length)} ${t("sawTheirRole")}`
                : canDeal(event.status)
                  ? t("stepDealReady")
                  : t("stepDealHint")
            }
            open={canDeal(event.status) || dealtCards}
          >
            {canDeal(event.status) ? (
              <>
                {players.length ? <SeatArrange eventId={event.id} people={players} /> : null}
                {error ? <Note tone="danger">{error}</Note> : null}
                <Button size="lg" onClick={() => void deal()}>
                  <Icon name="cards" className="h-5 w-5" />
                  {t("dealRoles")}
                </Button>
              </>
            ) : null}
            {dealtCards && game ? (
              <>
                <SeatTable
                  players={game.players.map((player) => ({
                    id: player.id,
                    seatNumber: player.seatNumber,
                    roleKey: player.roleKey,
                    roleName: player.roleName,
                    roleNameEn: player.roleNameEn,
                    faction: asFaction(player.faction) ?? "citizen",
                    alive: player.alive,
                    user: player.user,
                  }))}
                  showRoles
                  look={() => ({ enabled: true })}
                  center={<TableCenter title={t("stepDeal")} value={n(game.players.length)} />}
                />
                {!live && seenCount < game.players.length ? (
                  <p className="px-1 text-[15px] text-muted">
                    {t("notSeenYet")}:{" "}
                    {game.players
                      .filter((player) => !player.revealedAt)
                      .map((player) => pick(player.user.displayName, player.user.displayNameEn))
                      .join("، ")}
                  </p>
                ) : null}
                {amNarrator || user.isGroupAdmin ? (
                  <Button size="lg" href={`/games/${game.id}/narrator`}>
                    <Icon name="play" className="h-5 w-5" />
                    {live ? t("continueNarrating") : t("startGame")}
                  </Button>
                ) : null}
              </>
            ) : null}
          </SetupStep>
        </section>
      ) : null}

      <ListGroup>
        {finalized && event.scenario ? (
          <div className="flex items-center">
            <ListRow href={`/events/${event.slug}/briefing`} icon="book" label={t("scenarioDescription")} hint={scenarioLabel} />
            <CopyLinkIcon path={`/events/${event.slug}/briefing`} />
          </div>
        ) : null}
        {past && winner ? (
          <div className="flex items-center">
            <ListRow href={`/events/${event.slug}/results`} icon="trophy" label={t("resultOverview")} hint={`${t("winner")}: ${t(winner)}`} />
            <CopyLinkIcon path={`/events/${event.slug}/results`} />
          </div>
        ) : null}
        <ListRow
          href={`/events/${event.slug}/players`}
          icon="seats"
          label={t("playerList")}
          hint={`${n(players.length)} ${t("playersWord")} · ${n(narrators.length)} ${t("narrator")}`}
          trailing={<AvatarStack people={[...narrators, ...players]} />}
        />
      </ListGroup>

      <Sheet open={sheet === "more"} onClose={() => setSheet(null)} title={t("more")}>
        <div className="space-y-3 pb-3">
          {user.isGroupAdmin && !past ? <ShareJoinLink slug={event.slug} /> : null}
          <ListGroup>
            {user.isGroupAdmin && !amNarrator && gameId && dealtCards ? (
              <ListRow href={`/games/${gameId}/narrator`} icon="play" label={t("openNarratorScreen")} />
            ) : null}
            {manage && canDeal(event.status) ? (
              <ListRow icon="undo" label={t("changeScenario")} onClick={() => void reopen()} />
            ) : null}
            {manage && dealtCards && !past ? (
              <ListRow icon="undo" label={t("backToSetup")} hint={t("backToSetupHint")} onClick={() => setSheet("reopen")} />
            ) : null}
            {user.isGroupAdmin && game && winner && !past ? (
              <ListRow icon="flag" label={t("closeGame")} onClick={() => void closeGameAction(game.id)} />
            ) : null}
            {user.isGroupAdmin && game && (!amNarrator || past) ? (
              <ListRow icon="flag" label={winner ? t("changeWinner") : t("endGame")} onClick={() => setSheet("end")} />
            ) : null}
            {user.isGroupAdmin && game ? (
              <ListRow icon="reset" tone="danger" label={t("resetGame")} onClick={() => setSheet("reset")} />
            ) : null}
            <ListRow href="/dashboard" icon="home" label={t("backHome")} />
          </ListGroup>
        </div>
      </Sheet>

      <Sheet open={sheet === "end"} onClose={() => setSheet(null)} title={t("whoWon")}>
        <p className="mb-3 px-1 text-[15px] text-muted">{past ? t("changeResultWarn") : t("gameOverWarn")}</p>
        <div className="space-y-2 pb-3">
          {(["citizen", "mafia", "independent"] as const).map((faction) => (
            <Button
              key={faction}
              size="lg"
              variant="secondary"
              className={faction === "citizen" ? "text-citizen" : faction === "mafia" ? "text-mafia" : "text-indie"}
              onClick={() => {
                setSheet(null);
                if (game) void endGameAction(game.id, faction).then(() => router.refresh());
              }}
            >
              {t(faction === "citizen" ? "townWins" : faction === "mafia" ? "mafiaWins" : "independentWins")}
            </Button>
          ))}
          <Button variant="quiet" onClick={() => setSheet(null)}>
            {t("cancel")}
          </Button>
        </div>
      </Sheet>

      <Sheet open={sheet === "reset" || sheet === "reopen"} onClose={() => setSheet(null)} title={sheet === "reset" ? t("resetGame") : t("backToSetup")}>
        <p className="mb-4 px-1 text-[15px] leading-7">{t("resetGameWarn")}</p>
        <div className="space-y-2 pb-3">
          <Button
            variant="danger"
            size="lg"
            onClick={() => (sheet === "reset" && game ? void resetGameAction(game.id) : void reopen())}
          >
            {t("yesResetGame")}
          </Button>
          <Button variant="quiet" onClick={() => setSheet(null)}>
            {t("cancel")}
          </Button>
        </div>
      </Sheet>

      {mine && cardOpen && gameId ? (
        <RoleReveal
          gameId={gameId}
          roleKey={mine.roleKey}
          roleName={mine.roleName}
          roleNameEn={mine.roleNameEn}
          faction={mine.faction as "citizen" | "mafia" | "independent"}
          description={roleCardCopy(
            mine.roleKey,
            { description: mine.roleDescription, descriptionEn: mine.roleDescriptionEn },
            game?.scenarioSnapshot
              ? zodiacRulesFromSnapshot(game.scenarioSnapshot)
              : zodiacRulesFromConfig(parseConfig(event.scenario?.configuration || "{}")),
            "fa",
          )}
          descriptionEn={roleCardCopy(
            mine.roleKey,
            { description: mine.roleDescription, descriptionEn: mine.roleDescriptionEn },
            game?.scenarioSnapshot
              ? zodiacRulesFromSnapshot(game.scenarioSnapshot)
              : zodiacRulesFromConfig(parseConfig(event.scenario?.configuration || "{}")),
            "en",
          )}
          backHref={`/events/${event.slug}`}
          onClose={() => setCardOpen(false)}
        />
      ) : null}
    </div>
  );
}

function PlayerPanel({
  registered,
  joinable,
  past,
  hasRole,
  onShowRole,
  onJoin,
  onLeave,
  onNarrate,
}: {
  registered: boolean;
  joinable: boolean;
  past: boolean;
  hasRole: boolean;
  onShowRole: () => void;
  onJoin: () => void;
  onLeave: () => void;
  onNarrate: () => void;
}) {
  const { t } = useLang();
  if (past) return null;
  if (hasRole) {
    return (
      <Panel className="space-y-3">
        <p className="text-[15px]">{t("roleReady")}</p>
        <Button size="lg" onClick={onShowRole}>
          <Icon name="eye" className="h-5 w-5" />
          {t("seeMyRole")}
        </Button>
      </Panel>
    );
  }
  if (joinable && !registered) {
    return (
      <Panel className="space-y-3">
        <p className="text-[15px]">{t("joinQuestion")}</p>
        <Button size="lg" onClick={onJoin}>
          {t("imComing")}
        </Button>
      </Panel>
    );
  }
  if (joinable && registered) {
    return (
      <Panel className="space-y-3">
        <Note tone="ok">{t("youAreOnTheList")}</Note>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={onLeave}>
            {t("cantCome")}
          </Button>
          <Button variant="secondary" onClick={onNarrate}>
            {t("beNarrator")}
          </Button>
        </div>
      </Panel>
    );
  }
  return <p className="px-1 text-[15px] text-muted">{registered ? t("waitForRoles") : t("closedJoin")}</p>;
}

function SetupStep({
  index,
  title,
  summary,
  done,
  open,
  children,
}: {
  index: number;
  title: string;
  summary: string;
  done: boolean;
  open: boolean;
  children: React.ReactNode;
}) {
  const { n } = useLang();
  return (
    <Panel className={`space-y-3 ${open ? "" : "opacity-90"}`}>
      <div className="flex items-center gap-3">
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-base font-bold ${
            done ? "bg-citizen/20 text-citizen" : open ? "bg-accent text-accent-ink" : "bg-raised text-muted"
          }`}
        >
          {done ? <Icon name="check" className="h-5 w-5" /> : n(index)}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold">{title}</h2>
          <p className="truncate text-sm text-muted">{summary}</p>
        </div>
      </div>
      {open ? children : null}
    </Panel>
  );
}
