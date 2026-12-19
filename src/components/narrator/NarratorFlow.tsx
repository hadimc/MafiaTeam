"use client";

import { useEffect, useState } from "react";
import { useLang } from "@/lib/lang";
import type { Msg } from "@/lib/i18n";
import { useGameLive } from "@/lib/useGameLive";
import { faceOffCardDrawn } from "@/lib/nightFocus";
import { suggestEnd } from "@/lib/endgame";
import { buildSteps, resolveStepIndex, type StepKey } from "@/lib/narratorSteps";
import { stageName, stepCopy } from "@/lib/narratorCopy";
import { readSnapshot, type SnapshotExitCard } from "@/lib/scenario";
import { zodiacRulesFromSnapshot } from "@/lib/zodiac";
import {
  dayTasks,
  gunnerActiveHolders,
  nextStage,
  nightLine,
  nightTasks,
  persistStage,
  prevStage,
  publicPlayerIds,
  scenarioRoleKeys,
  stageFromGame,
  type Stage,
} from "@/lib/stages";
import { Button, Icon, ListGroup, ListRow, Sheet } from "@/components/ui";
import { ExitCardShow, LotteryShow } from "@/components/HoldFlipCard";
import {
  closeGameAction,
  drawExitCardAction,
  eliminatePlayerAction,
  endGameAction,
  recordLotteryAction,
  reopenGameAction,
  resetGameAction,
  revivePlayerAction,
  setStageAction,
  startGameAction,
} from "@/server/actions/games";
import { DayStep } from "./DaySteps";
import { EndSuggestionCard, GameOverPanel, winsLabel } from "./EndGame";
import { NightStep, type StepProps } from "./NightSteps";
import { SeatTable, TableCenter } from "./SeatTable";
import { dayExit, stepPick, stepStatus, type StepStatus } from "./logic";
import type { Faction, Game, JackOut, Player } from "./types";

const ERRORS: Record<string, Msg> = {
  role_out: "errRoleOut",
  blocked: "errBlocked",
  used: "errUsed",
  spent: "errSpent",
  self_save: "errSelfSave",
  mafia: "errMafia",
  no_mafia_loss: "purchaseLocked",
  out_of_ammo: "errSpent",
  repeat: "errRepeat",
  frozen: "jackFrozen",
  self: "errSelf",
  self_real: "errSelf",
  not_zodiac_night: "errZodiacNight",
};

function stageOrder(stage: Stage) {
  return stage.n * 2 + (stage.kind === "night" ? 1 : 0);
}

function exitingPlayer(game: Game, lang: "fa" | "en") {
  const player = game.players.find((item) => item.id === dayExit(game).proposedId);
  if (!player) return null;
  return {
    name: lang === "fa" ? player.user.displayName : player.user.displayNameEn || player.user.displayName,
    role: lang === "fa" ? player.roleName : player.roleNameEn || player.roleName,
  };
}

export function NarratorFlow({ game }: { game: Game }) {
  const { t, lang, n, name } = useLang();
  useGameLive(game.id);

  useEffect(() => {
    if (game.currentPhase === "lobby" && game.status !== "finished") void startGameAction(game.id);
  }, [game.currentPhase, game.status, game.id]);

  const stage = stageFromGame(game);
  const order = stageOrder(stage);
  const living = game.players.filter((player) => player.alive);
  const dead = game.players.filter((player) => !player.alive);
  const snapshot = readSnapshot(game.scenarioSnapshot);
  const zodiacRules = zodiacRulesFromSnapshot(game.scenarioSnapshot);
  const scenarioKeys = scenarioRoleKeys(snapshot.roles);
  const publicIds = publicPlayerIds(game.actions);
  const lineFor = (roleKey: string) => nightLine(roleKey, scenarioKeys, game.players, publicIds);
  const scriptRoles = [...scenarioKeys].filter((key) => lineFor(key) !== "skip");
  const livingRoles = new Set(living.map((player) => player.roleKey));
  const mayorCoupon = game.actions.find(
    (action) => action.actionType === "mayorVeto" || action.actionType === "mayorCoupon",
  );
  const [defendersByDay, setDefendersByDay] = useState<Record<number, string[]>>({});
  const defenders = defendersByDay[stage.n] ?? [];
  // One defender cannot tie, so the Blue / Green lottery is only for a recorded tie.
  const lotteryNeeded = defenders.length !== 1 || dayExit(game).vote?.result === "tie";
  const tasks =
    stage.kind === "day"
      ? dayTasks(
          stage,
          scriptRoles,
          mayorCoupon?.dayNumber ?? null,
          livingRoles,
          gunnerActiveHolders(game.actions).size > 0,
          lotteryNeeded,
        )
      : nightTasks(
          stage,
          dead.length > 0,
          lineFor,
          game.actions.find((action) => action.actionType === "faceChange")?.dayNumber ?? null,
          zodiacRules.shootNights,
        );
  const steps = buildSteps({
    stage,
    tasks: tasks.map((task) => task.key),
    lineFor,
    faceOffDrawn: faceOffCardDrawn(game.actions),
  });

  const [skippedMap, setSkippedMap] = useState<Record<string, boolean>>({});
  const skipKey = (step: StepKey) => `${order}:${step}`;
  const statusOf = (step: StepKey): StepStatus =>
    stepStatus(step, game, stage, lineFor, Boolean(skippedMap[skipKey(step)]));

  const [cursor, setCursor] = useState(() => {
    const firstTodo = steps.findIndex((step) => statusOf(step) === "todo");
    const index = firstTodo >= 0 ? firstTodo : 0;
    return { order, step: steps[index] ?? null, index };
  });
  if (cursor.order !== order) {
    const forward = order > cursor.order;
    const index = forward ? 0 : Math.max(0, steps.length - 1);
    setCursor({ order, step: steps[index] ?? null, index });
  }
  const index = resolveStepIndex(steps, cursor.step, cursor.index);
  const step = steps[index] ?? null;
  const goTo = (next: number) => setCursor({ order, step: steps[next] ?? null, index: next });

  const [pendingId, setPendingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [sheet, setSheet] = useState<
    null | "steps" | "more" | "seats" | "end" | "confirmEnd" | "reopen" | "reset" | "back"
  >(null);
  const [endPick, setEndPick] = useState<Faction | null>(null);
  const [endDismissed, setEndDismissed] = useState<number | null>(null);
  const [helpOpen, setHelpOpen] = useState(game.event.showHints);
  const [jackOut, setJackOut] = useState<JackOut | null>(null);
  const [lotteryOpen, setLotteryOpen] = useState(false);
  const [exitCard, setExitCard] = useState<SnapshotExitCard | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [index, order]);

  useEffect(() => {
    const root = document.documentElement;
    if (stage.kind === "day") root.dataset.theme = "day";
    else delete root.dataset.theme;
    return () => {
      delete root.dataset.theme;
    };
  }, [stage.kind]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(id);
  }, [toast]);

  function act(task: () => Promise<unknown>, id?: string) {
    setPendingId(id ?? "_");
    void (async () => {
      try {
        const result = (await task()) as { error?: string } | undefined | void;
        if (result && typeof result === "object" && result.error) {
          setToast(t(ERRORS[result.error] ?? "saveFailed"));
        }
      } catch {
        setToast(t("saveFailed"));
      } finally {
        setPendingId(null);
      }
    })();
  }

  async function moveStage(target: Stage) {
    setBusy(true);
    try {
      const result = await setStageAction(game.id, persistStage(target));
      if (result && "jackOut" in result && result.jackOut) setJackOut(result.jackOut);
    } catch {
      setToast(t("saveFailed"));
    } finally {
      setBusy(false);
    }
  }

  const back = prevStage(stage);
  const isLast = index >= steps.length - 1;
  const status = step ? statusOf(step) : "free";
  const intro = stage.n === 0;
  const copy = step ? stepCopy(step, lang, { intro, mayor: scenarioKeys.has("mayor") }) : null;
  const over = game.status === "finished" || Boolean(game.winningFaction);
  const endSuggestion =
    !over && stage.kind === "day" && stage.n >= 1 && index === 0 && endDismissed !== order ? suggestEnd(game.players) : null;

  function askEnd(faction: Faction) {
    setEndPick(faction);
    setSheet("confirmEnd");
  }

  function next() {
    if (!isLast) return goTo(index + 1);
    void moveStage(nextStage(stage));
  }

  function previous() {
    if (index > 0) return goTo(index - 1);
    if (back) setSheet("back");
  }

  const nextLabel = isLast
    ? stage.kind === "night"
      ? t("startDay")
      : t("startNight")
    : step === "speak"
      ? t("endTalking")
      : step === "defense"
        ? t("endDefense")
        : t("next");

  const props: StepProps = {
    game,
    stage,
    copy: copy ?? { title: "", say: [] },
    lineFor,
    skipped: step ? Boolean(skippedMap[skipKey(step)]) : false,
    setSkipped: (value) => step && setSkippedMap((map) => ({ ...map, [skipKey(step)]: value })),
    act,
    pendingId,
  };

  const counts = {
    citizen: living.filter((player) => player.faction === "citizen").length,
    mafia: living.filter((player) => player.faction === "mafia").length,
    independent: living.filter((player) => player.faction === "independent").length,
  };

  return (
    <div className="flex min-h-dvh flex-col bg-bg text-ink">
      <header className="sticky-below-status sticky z-30 border-b border-line bg-bg/95 px-4 pb-3 pt-3 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
              stage.kind === "night" && !over ? "bg-accent/15 text-accent" : "bg-warn/15 text-warn"
            }`}
          >
            <Icon name={over ? "flag" : stage.kind === "night" ? "moon" : "sun"} />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-bold leading-7">{over ? t("gameOver") : stageName(stage, lang, n)}</h1>
            <p className="text-[13px] leading-5 text-muted">
              {n(living.length)} {t("inGame")} · <span className="text-citizen">{t("citizen")} {n(counts.citizen)}</span> ·{" "}
              <span className="text-mafia">{t("mafia")} {n(counts.mafia)}</span>
              {counts.independent ? (
                <>
                  {" "}
                  · <span className="text-indie">{t("independent")} {n(counts.independent)}</span>
                </>
              ) : null}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSheet("more")}
            className="flex min-h-11 shrink-0 items-center gap-1 rounded-2xl border border-line bg-raised px-3 text-sm font-semibold"
          >
            <Icon name="more" className="h-5 w-5" />
            {t("more")}
          </button>
        </div>
        {steps.length > 0 && !over ? (
          <>
            <div className="mt-3 flex gap-1" aria-hidden>
              {steps.map((item, i) => (
                <span
                  key={item}
                  className={`h-1.5 flex-1 rounded-full ${
                    i < index ? "bg-accent" : i === index ? "bg-accent/60" : "bg-line"
                  }`}
                />
              ))}
            </div>
            <div className="mt-2 flex items-center justify-between gap-3">
              <p className="min-w-0 truncate text-sm">
                <span className="text-muted">
                  {t("stepOf")} {n(index + 1)} {t("of")} {n(steps.length)} ·
                </span>{" "}
                <span className="font-bold">{copy?.title}</span>
              </p>
              <button type="button" onClick={() => setSheet("steps")} className="shrink-0 text-sm font-semibold text-accent">
                {t("allSteps")}
              </button>
            </div>
          </>
        ) : null}
      </header>

      <main className={`flex-1 space-y-4 px-4 pt-4 ${over ? "pb-10" : "pb-36"}`}>
        {over ? (
          <GameOverPanel
            game={game}
            onChangeWinner={() => setSheet("end")}
            onReopen={() => setSheet("reopen")}
            onClose={() => void closeGameAction(game.id)}
          />
        ) : step && copy ? (
          <>
            {endSuggestion ? (
              <EndSuggestionCard suggestion={endSuggestion} onEnd={askEnd} onDismiss={() => setEndDismissed(order)} />
            ) : null}
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-2xl font-bold leading-9">{copy.title}</h2>
              {copy.help ? (
                <button
                  type="button"
                  onClick={() => setHelpOpen((open) => !open)}
                  className={`mt-1 shrink-0 rounded-full border px-3 py-1 text-sm font-semibold ${
                    helpOpen ? "border-accent bg-accent/15 text-accent" : "border-line text-muted"
                  }`}
                >
                  {t("help")}
                </button>
              ) : null}
            </div>
            {helpOpen && copy.help ? <p className="-mt-2 text-[15px] leading-7 text-muted">{copy.help}</p> : null}
            {stage.kind === "night" ? (
              <NightStep key={`${order}:${step}`} step={step} p={props} />
            ) : (
              <DayStep
                key={`${order}:${step}`}
                step={step}
                p={{
                  ...props,
                  defenders: defendersByDay[stage.n] ?? [],
                  setDefenders: (ids) => setDefendersByDay((map) => ({ ...map, [stage.n]: ids })),
                  onJackOut: setJackOut,
                  onLottery: () => setLotteryOpen(true),
                  onExitCard: setExitCard,
                }}
              />
            )}
          </>
        ) : (
          <p className="text-muted">{t("nothingThisStage")}</p>
        )}
      </main>

      {over ? null : (
        <footer className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur-md">
          <div className="mx-auto max-w-md px-4 pt-3">
            {status === "todo" ? (
              <p className="mb-2 text-center text-[13px] text-muted">{t("answerToContinue")}</p>
            ) : null}
            <div className="grid grid-cols-[1fr_2fr] gap-2">
              <Button variant="secondary" size="lg" onClick={previous} disabled={busy || (index === 0 && !back)}>
                <Icon name="chevron" className="h-5 w-5 ltr:-scale-x-100" />
                {t("previous")}
              </Button>
              <Button size="lg" onClick={next} disabled={busy || status === "todo"}>
                {nextLabel}
                <Icon name="chevron" className="h-5 w-5 rtl:-scale-x-100" />
              </Button>
            </div>
          </div>
        </footer>
      )}

      <Sheet open={sheet === "steps"} onClose={() => setSheet(null)} title={`${stageName(stage, lang, n)} · ${t("allSteps")}`}>
        <ol className="space-y-1.5 pb-2">
          {steps.map((item, i) => {
            const itemStatus = statusOf(item);
            const picked = stepPick(item, game);
            return (
              <li key={item}>
                <button
                  type="button"
                  onClick={() => {
                    goTo(i);
                    setSheet(null);
                  }}
                  className={`flex min-h-14 w-full items-center gap-3 rounded-2xl border px-3 text-start ${
                    i === index ? "border-accent bg-accent/10" : "border-line bg-bg-elev"
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                      itemStatus === "done"
                        ? "bg-citizen/20 text-citizen"
                        : itemStatus === "todo"
                          ? "bg-warn/20 text-warn"
                          : "bg-raised text-muted"
                    }`}
                  >
                    {itemStatus === "done" ? <Icon name="check" className="h-4 w-4" /> : n(i + 1)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">
                      {stepCopy(item, lang, { intro, mayor: scenarioKeys.has("mayor") }).title}
                    </span>
                    {picked ? <span className="block truncate text-sm text-muted">{name(picked.user)}</span> : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </Sheet>

      <Sheet open={sheet === "more"} onClose={() => setSheet(null)} title={t("more")}>
        <ListGroup className="mb-3">
          {over ? null : (
            <>
              <ListRow icon="seats" label={t("fixSeats")} hint={t("fixSeatsHint")} onClick={() => setSheet("seats")} />
              <ListRow icon="list" label={t("allSteps")} onClick={() => setSheet("steps")} />
            </>
          )}
          <ListRow icon="chat" label={t("assistant")} hint={t("assistantSub")} href="/assistant" />
          <ListRow icon="history" label={t("gameHistory")} href={`/games/${game.id}/narrator/history`} />
          <ListRow icon="calendar" label={t("eventPage")} href={`/events/${game.event.slug}`} />
          <ListRow icon="home" label={t("backHome")} href="/dashboard" />
        </ListGroup>
        <ListGroup className="mb-3">
          <ListRow
            icon="flag"
            label={game.winningFaction ? t("changeWinner") : t("endGame")}
            hint={t("endGameHint")}
            onClick={() => setSheet("end")}
          />
          <ListRow icon="reset" tone="danger" label={t("resetGame")} onClick={() => setSheet("reset")} />
        </ListGroup>
      </Sheet>

      <SeatFixSheet
        open={sheet === "seats"}
        onClose={() => setSheet(null)}
        game={game}
        onToggle={(player) =>
          act(async () => {
            if (player.alive) {
              const result = await eliminatePlayerAction(game.id, player.id, "override");
              if (result && "jackOut" in result && result.jackOut) setJackOut(result.jackOut);
              return result;
            }
            return revivePlayerAction(game.id, player.id);
          }, player.id)
        }
        pendingId={pendingId}
      />

      <Sheet open={sheet === "end"} onClose={() => setSheet(null)} title={t("whoWon")}>
        <p className="mb-3 px-1 text-[15px] text-muted">{over ? t("changeResultWarn") : t("gameOverWarn")}</p>
        <div className="space-y-2 pb-2">
          {(["citizen", "mafia", "independent"] as const).map((faction) => (
            <Button
              key={faction}
              size="lg"
              variant="secondary"
              className={faction === "citizen" ? "text-citizen" : faction === "mafia" ? "text-mafia" : "text-indie"}
              onClick={() => askEnd(faction)}
            >
              {t(winsLabel(faction))}
            </Button>
          ))}
          <Button variant="quiet" onClick={() => setSheet(null)}>
            {t("cancel")}
          </Button>
        </div>
      </Sheet>

      <Sheet
        open={sheet === "confirmEnd" && Boolean(endPick)}
        onClose={() => setSheet(null)}
        title={over ? t("changeWinner") : t("endGameQuestion")}
      >
        {endPick ? (
          <div className="space-y-3 pb-2">
            <p
              className={`px-1 text-xl font-bold ${
                endPick === "citizen" ? "text-citizen" : endPick === "mafia" ? "text-mafia" : "text-indie"
              }`}
            >
              {t(winsLabel(endPick))}
            </p>
            <p className="px-1 text-[15px] leading-7 text-muted">{over ? t("changeResultWarn") : t("gameOverWarn")}</p>
            <Button
              size="lg"
              onClick={() => {
                setSheet(null);
                act(() => endGameAction(game.id, endPick));
              }}
            >
              {over ? t("confirm") : t("yesEndGame")}
            </Button>
            <Button variant="quiet" onClick={() => setSheet(null)}>
              {t("cancel")}
            </Button>
          </div>
        ) : null}
      </Sheet>

      <Sheet open={sheet === "reopen"} onClose={() => setSheet(null)} title={t("reopenGame")}>
        <p className="mb-4 px-1 text-[15px] leading-7">{t("reopenGameWarn")}</p>
        <div className="space-y-2 pb-2">
          <Button
            size="lg"
            onClick={() => {
              setSheet(null);
              act(() => reopenGameAction(game.id));
            }}
          >
            {t("yesReopen")}
          </Button>
          <Button variant="quiet" onClick={() => setSheet(null)}>
            {t("cancel")}
          </Button>
        </div>
      </Sheet>

      <Sheet open={sheet === "reset"} onClose={() => setSheet(null)} title={t("resetGame")}>
        <p className="mb-4 px-1 text-[15px] leading-7">{t("resetGameWarn")}</p>
        <div className="space-y-2 pb-2">
          <Button variant="danger" size="lg" onClick={() => void resetGameAction(game.id)}>
            {t("yesResetGame")}
          </Button>
          <Button variant="quiet" onClick={() => setSheet(null)}>
            {t("cancel")}
          </Button>
        </div>
      </Sheet>

      <Sheet open={sheet === "back"} onClose={() => setSheet(null)} title={back ? `${t("goBackTo")} ${stageName(back, lang, n)}؟` : ""}>
        <p className="mb-4 px-1 text-[15px] leading-7">
          {stage.kind === "day" ? t("backToNightWarn") : t("backToDayWarn")}
        </p>
        <div className="space-y-2 pb-2">
          <Button
            size="lg"
            onClick={() => {
              setSheet(null);
              if (back) void moveStage(back);
            }}
          >
            {t("yesGoBack")}
          </Button>
          <Button variant="quiet" onClick={() => setSheet(null)}>
            {t("cancel")}
          </Button>
        </div>
      </Sheet>

      <Sheet open={Boolean(jackOut)} onClose={() => setJackOut(null)} title={t("announceNow")}>
        {jackOut ? (
          <div className="space-y-3 pb-2">
            <div className="rounded-3xl border border-accent/30 bg-accent/10 px-4 py-3.5">
              <p className="text-[19px] font-semibold leading-8">«{t("jackOutLine")}»</p>
            </div>
            <p className="px-1 text-[15px] text-muted">
              {t("jackOutWhy")} ({jackOut.cursedName} → {jackOut.jackName})
            </p>
            <Button size="lg" onClick={() => setJackOut(null)}>
              {t("announced")}
            </Button>
          </div>
        ) : null}
      </Sheet>

      {lotteryOpen ? (
        <LotteryShow
          onClose={() => setLotteryOpen(false)}
          onReveal={(color) => act(() => recordLotteryAction(game.id, color))}
        />
      ) : null}
      {exitCard ? (
        <ExitCardShow
          card={exitCard}
          exitingPlayer={exitingPlayer(game, lang)}
          onClose={() => setExitCard(null)}
          onDrawn={() => {
            const drawerId = dayExit(game).proposedId ?? undefined;
            return act(() => drawExitCardAction(game.id, exitCard.id, drawerId));
          }}
        />
      ) : null}

      {toast ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-28 z-[80] flex justify-center px-6">
          <p className="rounded-2xl bg-ink px-4 py-2.5 text-center text-[15px] font-semibold text-bg shadow-lg">{toast}</p>
        </div>
      ) : null}
    </div>
  );
}

function SeatFixSheet({
  open,
  onClose,
  game,
  onToggle,
  pendingId,
}: {
  open: boolean;
  onClose: () => void;
  game: Game;
  onToggle: (player: Player) => void;
  pendingId: string | null;
}) {
  const { t, name } = useLang();
  const [confirm, setConfirm] = useState<Player | null>(null);
  return (
    <Sheet
      open={open}
      onClose={() => {
        setConfirm(null);
        onClose();
      }}
      title={t("fixSeats")}
    >
      <p className="mb-2 px-1 text-[15px] text-muted">{t("fixSeatsHelp")}</p>
      <SeatTable
        players={game.players}
        look={(player) => ({ enabled: true, selected: player.id === confirm?.id })}
        onPick={setConfirm}
        pendingId={pendingId}
        center={<TableCenter title={t("tapASeat")} />}
      />
      {confirm ? (
        <div className="mt-3 space-y-2 pb-2">
          <p className="px-1 text-[15px] font-semibold">
            {confirm.alive ? t("takeOutQuestion") : t("bringBackQuestion")} — {name(confirm.user)}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant={confirm.alive ? "danger" : "primary"}
              onClick={() => {
                onToggle(confirm);
                setConfirm(null);
              }}
            >
              {confirm.alive ? t("takeOut") : t("bringBack")}
            </Button>
            <Button variant="secondary" onClick={() => setConfirm(null)}>
              {t("cancel")}
            </Button>
          </div>
        </div>
      ) : (
        <div className="pb-3" />
      )}
    </Sheet>
  );
}
