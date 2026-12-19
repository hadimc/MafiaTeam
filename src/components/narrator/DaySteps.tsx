"use client";

import { useState } from "react";
import { useLang } from "@/lib/lang";
import { personName } from "@/lib/i18n";
import type { StepKey } from "@/lib/narratorSteps";
import { readSnapshot, type SnapshotExitCard } from "@/lib/scenario";
import {
  activeJackCurse,
  beautifulMindDeckState,
  beautifulMindHasGuess,
  beautifulMindKindsAvailable,
  gunnerActiveHolders,
  gunnerShotsOnDay,
  handcuffsTarget,
  lastNightReport,
  sixthSenseGuess,
  tonightAction,
  tonightBeautifulMindGuess,
  type BeautifulMindKind,
  type GunnerBullet,
} from "@/lib/stages";
import { zodiacRulesFromSnapshot } from "@/lib/zodiac";
import { Button, Icon, Segmented } from "@/components/ui";
import {
  clearBeautifulMindGuessAction,
  clearDayChoiceAction,
  discardExitCardAction,
  eliminatePlayerAction,
  recordBeautifulMindGuessAction,
  recordExitVoteAction,
  recordGunnerShotAction,
  undoGunnerShotAction,
  recordMayorAction,
  recordStageAction,
  revivePlayerAction,
  showJackAction,
  undoLastInquiryAction,
} from "@/server/actions/games";
import { AnswerRow, Ask, ChoiceButton, PrivateNote, RoleChip, SayCard, TalkClock } from "./parts";
import { SeatTable, TableCenter } from "./SeatTable";
import { dayExit, removedToday } from "./logic";
import type { StepProps } from "./NightSteps";
import type { Game, JackOut, Player } from "./types";

export type DayProps = StepProps & {
  defenders: string[];
  setDefenders: (ids: string[]) => void;
  onJackOut: (value: JackOut) => void;
  onLottery: () => void;
  onExitCard: (card: SnapshotExitCard) => void;
};

function byIdOf(game: Game) {
  return new Map(game.players.map((player) => [player.id, player]));
}

function joinNames(names: string[], lang: "fa" | "en") {
  if (names.length <= 1) return names.join("");
  const sep = lang === "fa" ? "، " : ", ";
  const and = lang === "fa" ? " و " : " and ";
  return names.slice(0, -1).join(sep) + and + names[names.length - 1];
}

function NightBriefStep({ p }: { p: DayProps }) {
  const { t, lang, name, pick } = useLang();
  const { game } = p;
  const byId = byIdOf(game);
  const report = lastNightReport(
    game.actions,
    game.currentDay,
    game.players,
    zodiacRulesFromSnapshot(game.scenarioSnapshot),
  );
  const leave = report.leaveIds.map((id) => byId.get(id)).filter((player): player is Player => Boolean(player));
  const back = report.returnIds.map((id) => byId.get(id)).filter((player): player is Player => Boolean(player));
  const kane = report.kaneMafiaMarkId ? byId.get(report.kaneMafiaMarkId) : undefined;
  const leaveNames = joinNames(leave.map((player) => name(player.user)), lang);
  const backNames = joinNames(back.map((player) => name(player.user)), lang);
  const sixth = tonightAction(game.actions, game.currentDay - 1, "sixthSense");
  const sixthPlayer =
    sixthSenseGuess(sixth) === "correct" && sixth?.targetPlayerId ? byId.get(sixth.targetPlayerId) : undefined;
  const lines: string[] = [];
  if (lang === "fa") {
    lines.push(
      leave.length === 0
        ? "همه بیدار شوند. دیشب کسی از بازی بیرون نرفت."
        : `همه بیدار شوند. دیشب ${leaveNames} از بازی بیرون ${leave.length > 1 ? "رفتند" : "رفت"}.`,
    );
    if (back.length) lines.push(`${backNames} به بازی ${back.length > 1 ? "برگشتند" : "برگشت"}.`);
    for (const player of leave.filter((item) => item.faction === "independent")) {
      lines.push(`${name(player.user)} ${player.roleName} بود.`);
    }
    if (kane) lines.push(`${name(kane.user)} ${kane.roleName} است.`);
    if (sixthPlayer) {
      lines.push(
        `با حس ششم پدرخوانده، نقش ${name(sixthPlayer.user)} که ${sixthPlayer.roleName} بود درست حدس زده شد.`,
      );
    }
  } else {
    lines.push(
      leave.length === 0
        ? "Everyone wake up. Nobody left the game last night."
        : `Everyone wake up. Last night ${leaveNames} left the game.`,
    );
    if (back.length) lines.push(`${backNames} ${back.length > 1 ? "are" : "is"} back in the game.`);
    for (const player of leave.filter((item) => item.faction === "independent")) {
      lines.push(`${name(player.user)} was ${player.roleNameEn}.`);
    }
    if (kane) lines.push(`${name(kane.user)} is ${kane.roleNameEn}.`);
    if (sixthPlayer) {
      lines.push(
        `With the Godfather’s sixth sense, ${name(sixthPlayer.user)}’s role of ${sixthPlayer.roleNameEn} was guessed correctly.`,
      );
    }
  }
  const kaneLeaving = leave.find((player) => player.roleKey === "kane");
  const notes = [...game.actions]
    .reverse()
    .find((action) => action.actionType === "nightResolved" && action.dayNumber === game.currentDay - 1);
  return (
    <>
      <SayCard lines={lines} />
      {kane ? <PrivateNote tone="warn">{t("kaneRevealNote")}</PrivateNote> : null}
      {kaneLeaving ? (
        <PrivateNote>
          {name(kaneLeaving.user)} — {t("kaneLeavesNote")}
        </PrivateNote>
      ) : null}
      <SeatTable
        players={game.players}
        showRoles={false}
        look={(player) => ({
          enabled: false,
          mark: leave.some((item) => item.id === player.id) ? "danger" : undefined,
          selected: back.some((item) => item.id === player.id),
        })}
        center={
          <TableCenter
            title={t("lastNight")}
            value={leave.length ? leaveNames : t("nobodyLeft")}
            tone={leave.length ? "mafia" : "citizen"}
          />
        }
      />
      {leave.some((player) => player.faction === "independent") ? (
        <p className="px-1 text-sm text-muted">
          {pick("نقش مستقل‌ها را اعلام کنید.", "Announce the role of an independent who left.")}
        </p>
      ) : null}
      {notes ? (
        <PrivateNote title={t("lastNightNotes")}>
          <ul className="list-disc space-y-1 ps-5">
            {(lang === "fa" ? notes.message : notes.messageEn).split("\n").map((line, index) => (
              <li key={index}>{line}</li>
            ))}
          </ul>
        </PrivateNote>
      ) : null}
    </>
  );
}

function InquiryStep({ p }: { p: DayProps }) {
  const { t, n, lang } = useLang();
  const { game } = p;
  const living = game.players.filter((player) => player.alive);
  const dead = game.players.filter((player) => !player.alive);
  const count = (list: Player[], faction: string) => list.filter((player) => player.faction === faction).length;
  const out = { citizen: count(dead, "citizen"), mafia: count(dead, "mafia"), independent: count(dead, "independent") };
  const inPlay = { citizen: count(living, "citizen"), mafia: count(living, "mafia"), independent: count(living, "independent") };
  const used = game.actions.filter((action) => action.actionType === "inquiry").length;
  const line =
    lang === "fa"
      ? `تا الان ${n(out.citizen)} شهروند، ${n(out.mafia)} مافیا و ${n(out.independent)} مستقل از بازی بیرون رفته‌اند.`
      : `So far ${out.citizen} Citizen, ${out.mafia} Mafia and ${out.independent} Independent have left the game.`;
  return (
    <>
      <SayCard lines={[line]} />
      <div className="grid grid-cols-3 gap-2 text-center">
        <Count label={t("citizen")} value={inPlay.citizen} tone="text-citizen" />
        <Count label={t("mafia")} value={inPlay.mafia} tone="text-mafia" />
        <Count label={t("independent")} value={inPlay.independent} tone="text-indie" />
      </div>
      <p className="px-1 text-center text-sm text-muted">{t("stillInPlay")}</p>
      <p className="px-1 text-[15px]">
        {t("inquiriesUsed")}: {n(used)} / {n(2)}
      </p>
      <Button
        disabled={used >= 2}
        onClick={() =>
          p.act(() =>
            recordStageAction(
              game.id,
              "inquiry",
              `Inquiry asked. Out: Citizen ${out.citizen}, Mafia ${out.mafia}, Independent ${out.independent}. In play: Citizen ${inPlay.citizen}, Mafia ${inPlay.mafia}, Independent ${inPlay.independent}.`,
              undefined,
              undefined,
              `استعلام گرفته شد. بیرون: شهروند ${out.citizen}، مافیا ${out.mafia}، مستقل ${out.independent}.`,
            ),
          )
        }
      >
        {t("recordInquiry")}
      </Button>
      {used > 0 ? (
        <Button variant="quiet" onClick={() => p.act(() => undoLastInquiryAction(game.id))}>
          {t("removeLastInquiry")}
        </Button>
      ) : null}
    </>
  );
}

function Count({ label, value, tone }: { label: string; value: number; tone: string }) {
  const { n } = useLang();
  return (
    <div className="rounded-2xl border border-line bg-card py-2.5">
      <p className={`text-2xl font-bold ${tone}`}>{n(value)}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}

function nextLiving(players: Player[], fromId: string | null, pool?: Set<string>) {
  const seats = [...players]
    .filter((player) => player.alive && (!pool || pool.has(player.id)))
    .sort((a, b) => a.seatNumber - b.seatNumber);
  if (seats.length === 0) return null;
  const index = seats.findIndex((player) => player.id === fromId);
  return seats[(index + 1) % seats.length].id;
}

function TalkStep({ p, defense = false }: { p: DayProps; defense?: boolean }) {
  const { t, name } = useLang();
  const { game } = p;
  const pool = defense && p.defenders.length ? new Set(p.defenders) : undefined;
  const [speaker, setSpeaker] = useState<string | null>(null);
  const current = game.players.find((player) => player.id === speaker);
  return (
    <>
      <SayCard lines={p.copy.say} />
      <SeatTable
        players={game.players}
        showRoles={false}
        look={(player) => ({
          enabled: player.alive && (!pool || pool.has(player.id)),
          mark: player.id === speaker ? "speaker" : undefined,
        })}
        onPick={(player) => setSpeaker(player.id)}
        center={
          current ? (
            <TableCenter title={t("speaking")} value={name(current.user)} tone="accent" />
          ) : (
            <TableCenter title={t("tapWhoSpeaks")} />
          )
        }
      />
      <Button variant="secondary" onClick={() => setSpeaker(nextLiving(game.players, speaker, pool))}>
        {t("nextSpeaker")}
      </Button>
      <TalkClock />
    </>
  );
}

function DayShotStep({ p }: { p: DayProps }) {
  const { t, name } = useLang();
  const { game } = p;
  const byId = byIdOf(game);
  const [firing, setFiring] = useState<string | null>(null);
  const holders = [...gunnerActiveHolders(game.actions).entries()]
    .map(([playerId, gift]) => ({ player: byId.get(playerId), ...gift }))
    .filter((row): row is { player: Player; bulletType: GunnerBullet; day: number } => Boolean(row.player?.alive));
  const shots = gunnerShotsOnDay(game.actions, game.currentDay);
  if (holders.length === 0 && shots.length === 0) {
    return <PrivateNote>{t("nobodyHasGun")}</PrivateNote>;
  }
  const shooter = holders.find((row) => row.player.id === firing);
  return (
    <>
      {shots.map((shot) => {
        const holder = byId.get(shot.holderId);
        const target = byId.get(shot.targetId);
        return (
          <PrivateNote key={shot.id} tone={shot.bulletType === "real" ? "warn" : "ok"}>
            <p>
              <span className="font-bold">{name(holder?.user)}</span> {t("usedGun")}
              {target ? ` — ${name(target.user)}` : ""}
            </p>
            <p className="mt-1">
              {shot.bulletType === "real" ? (
                <>
                  {t("shotRealLeft")} <span className="font-bold">{name(target?.user)}</span>
                </>
              ) : (
                t("shotBlank")
              )}
            </p>
            <Button
              variant="secondary"
              size="sm"
              className="mt-2"
              onClick={() => p.act(() => undoGunnerShotAction(game.id, shot.id))}
            >
              <Icon name="undo" className="h-4 w-4" />
              {t("undoShot")}
            </Button>
          </PrivateNote>
        );
      })}
      <div className="space-y-2">
        {holders.map((row) => (
          <div
            key={row.player.id}
            className={`flex items-center justify-between gap-3 rounded-2xl border px-3 py-2.5 ${
              firing === row.player.id ? "border-accent bg-accent/10" : "border-line bg-card"
            }`}
          >
            <span className="flex min-w-0 items-center gap-2">
              <RoleChip player={row.player} />
              <span className="text-sm text-muted">{t("holdsGun")}</span>
            </span>
            <Button
              size="sm"
              className="w-auto px-4"
              variant={firing === row.player.id ? "primary" : "secondary"}
              onClick={() => setFiring(firing === row.player.id ? null : row.player.id)}
            >
              {firing === row.player.id ? t("cancel") : t("fired")}
            </Button>
          </div>
        ))}
      </div>
      {shooter ? (
        <>
          <Ask>
            {name(shooter.player.user)} — {t("shotAtWhom")}
          </Ask>
          <SeatTable
            players={game.players}
            showRoles={false}
            look={(player) => ({ enabled: player.alive && player.id !== shooter.player.id })}
            onPick={(player) => {
              setFiring(null);
              p.act(async () => {
                const result = await recordGunnerShotAction(game.id, shooter.player.id, player.id);
                if (result && "jackOut" in result && result.jackOut) p.onJackOut(result.jackOut);
                return result;
              }, player.id);
            }}
            pendingId={p.pendingId}
            center={<TableCenter title={t("tapTarget")} />}
          />
        </>
      ) : null}
    </>
  );
}

function DefenseVoteStep({ p }: { p: DayProps }) {
  const { t, n, name } = useLang();
  const { game } = p;
  const living = game.players.filter((player) => player.alive).length;
  const marked = new Set(p.defenders);
  return (
    <>
      <SayCard lines={p.copy.say} />
      <p className="px-1 text-[15px]">
        {t("livingPlayers")}: <span className="font-bold">{n(living)}</span>
      </p>
      <Ask>{t("whoGoesToDefense")}</Ask>
      <SeatTable
        players={game.players}
        showRoles={false}
        look={(player) => ({ enabled: player.alive, selected: marked.has(player.id) })}
        onPick={(player) =>
          p.setDefenders(marked.has(player.id) ? p.defenders.filter((id) => id !== player.id) : [...p.defenders, player.id])
        }
        center={
          <TableCenter
            title={t("defenders")}
            value={
              p.defenders.length
                ? p.defenders.map((id) => name(game.players.find((player) => player.id === id)?.user)).join("، ")
                : t("nobody")
            }
          />
        }
      />
      <p className="px-1 text-sm text-muted">{t("defendersHint")}</p>
    </>
  );
}

/** Defenders when marked, otherwise every living player. */
function defensePool(p: DayProps) {
  const marked = new Set(p.defenders);
  return {
    marked,
    eligible: (player: Player) => player.alive && (marked.size === 0 || marked.has(player.id)),
  };
}

function ElimVoteStep({ p }: { p: DayProps }) {
  const { t, name } = useLang();
  const { game } = p;
  const byId = byIdOf(game);
  const vote = dayExit(game).vote;
  const target = vote?.targetId ? byId.get(vote.targetId) : undefined;
  const { marked, eligible } = defensePool(p);
  return (
    <>
      <SayCard lines={p.copy.say} />
      <Ask>{p.copy.ask}</Ask>
      <SeatTable
        players={game.players}
        showRoles={false}
        look={(player) => ({
          enabled: eligible(player),
          selected: player.id === target?.id,
          mark: marked.has(player.id) ? "warn" : undefined,
        })}
        onPick={(player) =>
          p.act(
            () =>
              player.id === target?.id
                ? clearDayChoiceAction(game.id, "exitVote")
                : recordExitVoteAction(game.id, player.id),
            player.id,
          )
        }
        pendingId={p.pendingId}
        center={
          target ? (
            <TableCenter title={t("exitVote")} value={name(target.user)} tone="mafia" />
          ) : vote ? (
            <TableCenter value={vote.result === "tie" ? t("exitVoteTie") : t("exitVoteNobody")} tone="muted" />
          ) : (
            <TableCenter
              title={t("defenders")}
              value={p.defenders.length ? p.defenders.map((id) => name(byId.get(id)?.user)).join("، ") : t("tapASeat")}
            />
          )
        }
      />
      <div className="flex gap-2">
        <ChoiceButton active={vote?.result === "none"} onClick={() => p.act(() => recordExitVoteAction(game.id, null))}>
          {t("exitVoteNobody")}
        </ChoiceButton>
        {p.defenders.length === 1 && vote?.result !== "tie" ? null : (
          <ChoiceButton active={vote?.result === "tie"} onClick={() => p.act(() => recordExitVoteAction(game.id, null, true))}>
            {t("exitVoteTie")}
          </ChoiceButton>
        )}
      </div>
      {vote?.result === "tie" ? <PrivateNote>{t("exitVoteTieNote")}</PrivateNote> : null}
    </>
  );
}

function MayorStep({ p }: { p: DayProps }) {
  const { t, name } = useLang();
  const { game } = p;
  const [forcing, setForcing] = useState(false);
  const mayor = dayExit(game).mayor;
  const holder = game.players.find((player) => player.roleKey === "mayor" && player.alive);
  if (mayor) {
    const target = game.players.find((player) => player.id === mayor.targetId);
    return (
      <>
        <PrivateNote tone="ok" title={t("mayorUsed")}>
          {mayor.choice === "cancel" ? (
            t("mayorCancelDone")
          ) : (
            <>
              {t("mayorForceDone")} <span className="font-bold">{name(target?.user)}</span>
            </>
          )}
        </PrivateNote>
        <Button variant="secondary" onClick={() => p.act(() => clearDayChoiceAction(game.id, "mayorCoupon"))}>
          <Icon name="undo" className="h-5 w-5" />
          {t("undoMayor")}
        </Button>
      </>
    );
  }
  const { marked, eligible } = defensePool(p);
  return (
    <>
      <Ask holder={holder}>{p.copy.ask}</Ask>
      <div className="grid gap-2">
        <Button size="lg" variant="secondary" onClick={() => p.act(() => recordMayorAction(game.id, "cancel"))}>
          {t("mayorCancel")}
        </Button>
        <Button size="lg" variant={forcing ? "primary" : "secondary"} onClick={() => setForcing((value) => !value)}>
          {t("mayorForce")}
        </Button>
      </div>
      {forcing ? (
        <>
          <Ask>{t("mayorForceWho")}</Ask>
          <SeatTable
            players={game.players}
            showRoles={false}
            look={(player) => ({ enabled: eligible(player), mark: marked.has(player.id) ? "warn" : undefined })}
            onPick={(player) => p.act(() => recordMayorAction(game.id, "force", player.id), player.id)}
            pendingId={p.pendingId}
            center={<TableCenter title={t("tapASeat")} />}
          />
        </>
      ) : null}
      <AnswerRow noneLabel={p.copy.none} noneActive={p.skipped} onNone={() => p.setSkipped(true)} />
    </>
  );
}

function LotteryStep({ p }: { p: DayProps }) {
  const { t, lang } = useLang();
  const draws = p.game.actions.filter((action) => action.actionType === "tie" && action.dayNumber === p.game.currentDay);
  const last = draws[draws.length - 1];
  return (
    <>
      <Button size="lg" onClick={p.onLottery}>
        {t("drawBlueGreen")}
      </Button>
      {last ? <PrivateNote tone="ok">{lang === "fa" ? last.message : last.messageEn}</PrivateNote> : null}
    </>
  );
}

function exitCardDrawn(game: Game, cardId: string) {
  return game.actions.some((action) => {
    if (action.actionType !== "exit_card") return false;
    try {
      return (JSON.parse(action.metadata || "{}") as { id?: string }).id === cardId;
    } catch {
      return false;
    }
  });
}

function revealRoleNote(game: Game) {
  const drawn = [...game.actions].reverse().find((action) => {
    if (action.actionType !== "exit_card" || action.dayNumber !== game.currentDay) return false;
    try {
      return (JSON.parse(action.metadata || "{}") as { key?: string }).key === "reveal";
    } catch {
      return false;
    }
  });
  if (!drawn) return null;
  const id = drawn.targetPlayerId ?? dayExit(game).proposedId;
  return id ? game.players.find((player) => player.id === id) ?? null : null;
}

function ExitCardStep({ p }: { p: DayProps }) {
  const { t, pick, name } = useLang();
  const { game } = p;
  const snapshot = readSnapshot(game.scenarioSnapshot);
  const remaining = snapshot.exitCards.filter((card) => !card.used);
  const removed = snapshot.exitCards.filter((card) => card.used && !exitCardDrawn(game, card.id));
  const cuffDrawn =
    Boolean(handcuffsTarget(game.actions, game.currentDay)) ||
    game.actions.some((action) => {
      if (action.actionType !== "exit_card" || action.dayNumber !== game.currentDay) return false;
      try {
        return (JSON.parse(action.metadata || "{}") as { key?: string }).key === "handcuffs";
      } catch {
        return false;
      }
    });
  const cuffed = handcuffsTarget(game.actions, game.currentDay);
  const revealed = revealRoleNote(game);
  return (
    <>
      {remaining.length === 0 ? (
        <PrivateNote>{t("noExitCards")}</PrivateNote>
      ) : (
        <>
          <p className="px-1 text-[15px] font-semibold">{t("pickACard")}</p>
          <div className="grid grid-cols-4 gap-2">
            {remaining.map((card) => (
              <button
                key={card.id}
                type="button"
                onClick={() => p.onExitCard(card)}
                aria-label={t("exitCard")}
                className="playing-card card-pattern aspect-[3/4] rounded-xl"
              />
            ))}
          </div>
        </>
      )}
      {revealed ? (
        <PrivateNote title={t("exitingPlayerRole")}>
          <p className="font-bold">
            {name(revealed.user)} — {pick(revealed.roleName, revealed.roleNameEn)}
          </p>
        </PrivateNote>
      ) : null}
      <PrivateNote title={t("manageExitCards")}>
        {remaining.length ? (
          <ul className="mt-2 space-y-2">
            {remaining.map((card) => (
              <li key={card.id} className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate font-semibold">{pick(card.name, card.nameEn)}</span>
                <Button
                  variant="secondary"
                  size="sm"
                  className="w-auto shrink-0"
                  onClick={() => p.act(() => discardExitCardAction(game.id, card.id))}
                >
                  {t("removeExitCard")}
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
        {removed.length ? (
          <div className="mt-3 space-y-2">
            <p className="text-sm font-semibold text-muted">{t("removedExitCards")}</p>
            {removed.map((card) => (
              <div key={card.id} className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate font-semibold">{pick(card.name, card.nameEn)}</span>
                <Button
                  variant="secondary"
                  size="sm"
                  className="w-auto shrink-0"
                  onClick={() => p.act(() => discardExitCardAction(game.id, card.id))}
                >
                  {t("putExitCardBack")}
                </Button>
              </div>
            ))}
          </div>
        ) : null}
      </PrivateNote>
      <BeautifulMind game={game} act={p.act} />
      {cuffDrawn ? (
        <>
          <Ask>{t("handcuffsWho")}</Ask>
          <SeatTable
            players={game.players}
            look={(player) => ({ enabled: player.alive, selected: player.id === cuffed })}
            onPick={(player) =>
              p.act(
                () =>
                  recordStageAction(
                    game.id,
                    "handcuffs",
                    `Handcuffs → ${personName(player.user, "en")}`,
                    player.id,
                    undefined,
                    `دستبند ← ${personName(player.user, "fa")}`,
                  ),
                player.id,
              )
            }
            pendingId={p.pendingId}
            center={<TableCenter title={t("handcuffs")} />}
          />
          <p className="px-1 text-sm text-muted">{t("handcuffsHint")}</p>
        </>
      ) : null}
    </>
  );
}

function mindDrawnToday(game: Game) {
  return game.actions.some((action) => {
    if (action.actionType !== "exit_card" || action.dayNumber !== game.currentDay) return false;
    try {
      return (JSON.parse(action.metadata || "{}") as { key?: string }).key === "mind";
    } catch {
      return false;
    }
  });
}

function BeautifulMind({ game, act }: { game: Game; act: DayProps["act"] }) {
  const { t, name } = useLang();
  const snapshot = readSnapshot(game.scenarioSnapshot);
  const state = beautifulMindDeckState(snapshot.exitCards, game.actions);
  const drawn = mindDrawnToday(game);
  const guess = tonightBeautifulMindGuess(game.actions, game.currentDay);
  const jackShown = Boolean(dayExit(game).shownJackId);
  const kinds = beautifulMindKindsAvailable(game.players, game.actions, jackShown);
  const [kind, setKind] = useState<BeautifulMindKind | null>(kinds[0] ?? null);
  const drawerId = dayExit(game).proposedId;

  if (drawn) {
    if (guess) {
      const target = game.players.find((player) => player.id === guess.targetPlayerId);
      return (
        <PrivateNote tone={guess.result === "correct" ? "ok" : "warn"} title={t("beautifulMindGuess")}>
          <p>
            {guess.result === "correct" ? t("beautifulMindCorrect") : t("beautifulMindWrong")}
            {target ? ` · ${name(target.user)}` : ""}
          </p>
          <Button variant="secondary" size="sm" className="mt-2" onClick={() => act(() => clearBeautifulMindGuessAction(game.id))}>
            {t("beautifulMindClearGuess")}
          </Button>
        </PrivateNote>
      );
    }
    if (!kinds.length) {
      return <PrivateNote tone="warn" title={t("beautifulMind")}>{t("beautifulMindUseless")}</PrivateNote>;
    }
    const activeKind = kind && kinds.includes(kind) ? kind : kinds[0];
    return (
      <>
        <Ask>{t("beautifulMindGuess")}</Ask>
        <Segmented
          value={activeKind}
          onChange={setKind}
          options={kinds.map((value) => ({
            value,
            label:
              value === "nostradamus"
                ? t("beautifulMindGuessNostradamus")
                : value === "jack"
                  ? t("beautifulMindGuessJack")
                  : t("beautifulMindGuessCurse"),
          }))}
        />
        <p className="px-1 text-sm text-muted">{t("beautifulMindGuessWho")}</p>
        <SeatTable
          players={game.players}
          look={(player) => {
            const curseId = activeJackCurse(game.actions)?.playerId;
            const enabled =
              player.alive && (activeKind !== "curse" || player.id === curseId);
            return { enabled, selected: false };
          }}
          onPick={(player) =>
            act(() => recordBeautifulMindGuessAction(game.id, activeKind, player.id, drawerId ?? undefined), player.id)
          }
          center={<TableCenter title={t("beautifulMind")} />}
        />
      </>
    );
  }

  if (state !== "in_deck") return null;
  const useful = beautifulMindHasGuess(game.players, game.actions);
  return (
    <PrivateNote tone={useful ? "muted" : "warn"} title={t("beautifulMind")}>
      <p>{useful ? t("beautifulMindHint") : t("beautifulMindUseless")}</p>
    </PrivateNote>
  );
}

function RemoveStep({ p }: { p: DayProps }) {
  const { t, name } = useLang();
  const { game } = p;
  const byId = byIdOf(game);
  const exit = dayExit(game);
  const proposed = exit.proposedId ? byId.get(exit.proposedId) : undefined;
  const [choiceId, setChoiceId] = useState<string | null>(proposed?.alive && !p.skipped ? proposed.id : null);
  const choice = choiceId ? byId.get(choiceId) : undefined;
  const today = removedToday(game);
  const leaving = game.players.filter((player) => today.has(player.id));
  const votedOut = exit.votedOutIds.map((id) => byId.get(id)).filter((player): player is Player => Boolean(player));
  const shownJack = exit.shownJackId ? byId.get(exit.shownJackId) : undefined;
  const done = votedOut.length > 0 || Boolean(shownJack);
  const curse = activeJackCurse(game.actions);
  const cursed = curse ? byId.get(curse.playerId) : undefined;
  const canShowJack =
    choice?.roleKey === "jack" &&
    choice.alive &&
    !game.actions.some((action) => action.actionType === "shown" && action.targetPlayerId === choice.id);

  const leave = (player: Player) =>
    p.act(async () => {
      const result = await eliminatePlayerAction(game.id, player.id, "day", JSON.stringify({ via: "vote" }));
      if (result && "jackOut" in result && result.jackOut) p.onJackOut(result.jackOut);
      return result;
    }, player.id);

  const vote = exit.vote;
  const voteText = !vote
    ? "—"
    : vote.result === "out"
      ? name(byId.get(vote.targetId ?? "")?.user)
      : vote.result === "tie"
        ? t("exitVoteTie")
        : t("exitVoteNobody");

  return (
    <>
      {vote || exit.mayor ? (
        <PrivateNote>
          <p>
            {t("exitVote")}: <span className="font-semibold">{voteText}</span>
          </p>
          {exit.mayor ? (
            <p>
              {t("mayor")}:{" "}
              <span className="font-semibold">
                {exit.mayor.choice === "cancel"
                  ? t("mayorCancel")
                  : `${t("mayorForce")} — ${name(byId.get(exit.mayor.targetId ?? "")?.user)}`}
              </span>
            </p>
          ) : null}
        </PrivateNote>
      ) : null}
      <Ask>{p.copy.ask}</Ask>
      <SeatTable
        players={game.players}
        look={(player) => ({
          enabled: !done && player.alive,
          selected: !done && player.id === choiceId,
          mark: today.has(player.id) ? "danger" : undefined,
        })}
        onPick={(player) => {
          p.setSkipped(false);
          setChoiceId(player.id === choiceId ? null : player.id);
        }}
        pendingId={p.pendingId}
        center={
          !done && choice ? (
            <TableCenter title={choice.id === proposed?.id ? t("suggested") : t("picked")} value={name(choice.user)} tone="mafia" />
          ) : !done && p.skipped ? (
            <TableCenter value={t("nobodyLeftToday")} tone="muted" />
          ) : done || leaving.length ? (
            <TableCenter
              title={t("leftToday")}
              value={leaving.length ? leaving.map((player) => name(player.user)).join("، ") : t("nobody")}
              tone={leaving.length ? "mafia" : "muted"}
            />
          ) : (
            <TableCenter title={t("tapASeat")} />
          )
        }
      />

      {votedOut.map((player) => (
        <PrivateNote key={player.id} tone="danger" title={t("leftToday")}>
          <div className="flex items-center justify-between gap-3">
            <span className="font-bold">{name(player.user)}</span>
            <Button
              size="sm"
              variant="secondary"
              className="w-auto px-4"
              onClick={() => p.act(() => revivePlayerAction(game.id, player.id), player.id)}
            >
              <Icon name="undo" className="h-4 w-4" />
              {t("undo")}
            </Button>
          </div>
        </PrivateNote>
      ))}

      {shownJack ? (
        <PrivateNote tone="ok" title={t("jackShownDone")}>
          <div className="flex items-center justify-between gap-3">
            <span>
              {t("curseFixedOn")} <span className="font-bold">{cursed ? name(cursed.user) : "—"}</span>
            </span>
            <Button
              size="sm"
              variant="secondary"
              className="w-auto px-4"
              onClick={() => p.act(() => clearDayChoiceAction(game.id, "shown"))}
            >
              <Icon name="undo" className="h-4 w-4" />
              {t("undo")}
            </Button>
          </div>
        </PrivateNote>
      ) : null}

      {!done && choice ? (
        canShowJack ? (
          <>
            <PrivateNote tone="warn" title={t("jackShowInstead")}>
              <p>{t("jackShowHint")}</p>
              {cursed ? (
                <p className="mt-1">
                  {t("curseFixedOn")}: <span className="font-bold">{name(cursed.user)}</span>
                </p>
              ) : null}
            </PrivateNote>
            <Button size="lg" onClick={() => p.act(() => showJackAction(game.id), choice.id)}>
              {t("jackShowInstead")}
            </Button>
            <Button variant="secondary" onClick={() => leave(choice)}>
              {t("jackLeavesAnyway")}
            </Button>
          </>
        ) : (
          <Button size="lg" onClick={() => leave(choice)}>
            {t("confirm")}: {name(choice.user)} {t("leavesNow")}
          </Button>
        )
      ) : null}

      {!done ? (
        <>
          {choice ? <p className="px-1 text-sm text-muted">{t("tapToChange")}</p> : null}
          <AnswerRow
            noneLabel={t("nobodyLeftToday")}
            noneActive={p.skipped && !choice}
            onNone={() => {
              setChoiceId(null);
              p.setSkipped(true);
            }}
          />
        </>
      ) : null}
    </>
  );
}

export function DayStep({ step, p }: { step: StepKey; p: DayProps }) {
  switch (step) {
    case "nightBrief":
      return <NightBriefStep p={p} />;
    case "inquiry":
      return <InquiryStep p={p} />;
    case "speak":
      return <TalkStep p={p} />;
    case "dayShot":
      return <DayShotStep p={p} />;
    case "defenseVote":
      return <DefenseVoteStep p={p} />;
    case "defense":
      return <TalkStep p={p} defense />;
    case "elimVote":
      return <ElimVoteStep p={p} />;
    case "mayorVeto":
      return <MayorStep p={p} />;
    case "lottery":
      return <LotteryStep p={p} />;
    case "exitCard":
      return <ExitCardStep p={p} />;
    case "removePlayers":
      return <RemoveStep p={p} />;
    default:
      return null;
  }
}
