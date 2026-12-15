"use client";

import { useState } from "react";
import { useLang } from "@/lib/lang";
import { personName } from "@/lib/i18n";
import { nightNoteText } from "@/lib/nightNotes";
import type { StepCopy } from "@/lib/narratorCopy";
import type { StepKey } from "@/lib/narratorSteps";
import {
  gunnerAmmo,
  gunnerBulletType,
  jackCurseRound,
  lecterSelfSaved,
  mafiaLikeOrder,
  mafiaMainTonight,
  nightDisables,
  nostradamusCountsAsMafia,
  parseNostradamusChoice,
  resolveNight,
  sixthSenseGuess,
  tonightAction,
  tonightPicks,
  tonightTarget,
  townLikeOrder,
  type GunnerBullet,
  type NightLine,
  type Stage,
} from "@/lib/stages";
import { zodiacDescription, zodiacRulesFromSnapshot } from "@/lib/zodiac";
import { Button, Segmented } from "@/components/ui";
import {
  clearTonightAction,
  recordJackCurseAction,
  recordLeonShotAction,
  recordNostradamusAction,
  recordStageAction,
  resetFaceChangeAction,
  swapRolesAction,
} from "@/server/actions/games";
import { AnswerRow, Ask, PrivateNote, SayCard } from "./parts";
import { SeatTable, TableCenter } from "./SeatTable";
import {
  cancelledTonight,
  dayExit,
  detectiveReadsMafia,
  leonShotsUsed,
  mafiaOptions,
  otherNights,
  removedToday,
  roleState,
  type Blocked,
} from "./logic";
import type { Game, Player } from "./types";

export type StepProps = {
  game: Game;
  stage: Stage;
  copy: StepCopy;
  lineFor: (role: string) => NightLine;
  skipped: boolean;
  setSkipped: (value: boolean) => void;
  act: (task: () => Promise<unknown>, pendingId?: string) => void;
  pendingId: string | null;
};

function useLog() {
  return (roleFa: string, roleEn: string, player: Player, extraFa = "", extraEn = "") => ({
    en: `${roleEn} → ${personName(player.user, "en")}${extraEn}`,
    fa: `${roleFa} ← ${personName(player.user, "fa")}${extraFa}`,
  });
}

function byIdOf(game: Game) {
  return new Map(game.players.map((player) => [player.id, player]));
}

export function GoneNote() {
  const { t } = useLang();
  return <PrivateNote>{t("roleGoneNote")}</PrivateNote>;
}

function CancelledLine({ game, playerId }: { game: Game; playerId: string }) {
  const { t, pick } = useLang();
  const lost = cancelledTonight(game).get(playerId);
  if (!lost) return null;
  return (
    <p className="mt-1">
      <span className="font-bold text-danger">{t("pickCancelled")}:</span> {pick(lost.fa, lost.en)}
    </p>
  );
}

export function BlockedNote({ blocked, game }: { blocked: Blocked; game: Game }) {
  const { t, name, pick } = useLang();
  return (
    <PrivateNote tone="warn" title={t("cannotActTonight")}>
      <p>
        {name(blocked.player.user)} ({pick(blocked.player.roleName, blocked.player.roleNameEn)}) —{" "}
        {blocked.source === "handcuffs" ? t("blockedByHandcuffs") : t("blockedByMatador")}
      </p>
      <CancelledLine game={game} playerId={blocked.player.id} />
      <p className="mt-1 text-muted">{t("readAndNext")}</p>
    </PrivateNote>
  );
}

function SpentNote({ roleKey }: { roleKey: string }) {
  const { t } = useLang();
  const text =
    roleKey === "leon"
      ? t("leonSpent")
      : roleKey === "kane"
        ? t("kaneSpent")
        : roleKey === "constantine"
          ? t("constantineSpent")
          : roleKey === "gunner"
            ? t("gunnerSpent")
            : roleKey === "jack"
              ? t("jackFrozen")
              : t("abilitySpent");
  return (
    <PrivateNote>
      <p>{text}</p>
      <p className="mt-1 text-muted">{t("readAndNext")}</p>
    </PrivateNote>
  );
}

function PickCenter({ target, skipped, none }: { target?: Player; skipped: boolean; none?: string }) {
  const { t, name } = useLang();
  if (target) return <TableCenter title={t("picked")} value={name(target.user)} tone="accent" />;
  if (skipped && none) return <TableCenter value={none} tone="muted" />;
  return <TableCenter title={t("tapASeat")} />;
}

/** Generic single-target night ability. */
function RolePickStep({
  p,
  roleKey,
  type,
  eligible,
  cancelOnRetap = false,
  clearable = true,
  record,
  center,
  extra,
  roleFa,
  roleEn,
}: {
  p: StepProps;
  roleKey: string;
  type: string;
  eligible: (player: Player) => boolean;
  cancelOnRetap?: boolean;
  clearable?: boolean;
  record?: (player: Player) => Promise<unknown>;
  center?: (target: Player | undefined) => React.ReactNode;
  extra?: React.ReactNode;
  roleFa: string;
  roleEn: string;
}) {
  const log = useLog();
  const { game } = p;
  const state = roleState(game, roleKey, p.lineFor);
  const byId = byIdOf(game);
  const targetId = tonightTarget(game.actions, game.currentDay, type);
  const target = targetId ? byId.get(targetId) : undefined;
  const say = <SayCard lines={p.copy.say} after={p.copy.after} />;

  if (state.line !== "record" || !state.living) {
    return (
      <>
        {say}
        <GoneNote />
      </>
    );
  }
  if (state.blocked) {
    return (
      <>
        {say}
        <BlockedNote blocked={state.blocked} game={game} />
      </>
    );
  }
  if (state.spent) {
    return (
      <>
        {say}
        <SpentNote roleKey={roleKey} />
      </>
    );
  }

  const pickPlayer = (player: Player) => {
    if (player.id === targetId) {
      if (cancelOnRetap) p.act(() => clearTonightAction(game.id, type), player.id);
      return;
    }
    p.setSkipped(false);
    const message = log(roleFa, roleEn, player);
    p.act(
      () => (record ? record(player) : recordStageAction(game.id, type, message.en, player.id, undefined, message.fa)),
      player.id,
    );
  };

  return (
    <>
      {say}
      <Ask holder={state.living}>{p.copy.ask}</Ask>
      <SeatTable
        players={game.players}
        look={(player) => ({ enabled: eligible(player), selected: player.id === targetId })}
        onPick={pickPlayer}
        pendingId={p.pendingId}
        center={center ? center(target) : <PickCenter target={target} skipped={p.skipped} none={p.copy.none} />}
      />
      <AnswerRow
        noneLabel={p.copy.none || undefined}
        noneActive={p.skipped && !target}
        onNone={() => {
          if (target && clearable) p.act(() => clearTonightAction(game.id, type));
          p.setSkipped(true);
        }}
        canClear={Boolean(target) && clearable}
        onClear={() => {
          p.setSkipped(false);
          p.act(() => clearTonightAction(game.id, type));
        }}
      />
      {extra}
    </>
  );
}

function resolveNotes(game: Game, pattern: RegExp, lang: "fa" | "en") {
  const preview = resolveNight(game.actions, game.players, game.currentDay, zodiacRulesFromSnapshot(game.scenarioSnapshot));
  return preview.notes.filter((note) => pattern.test(note)).map((note) => nightNoteText(note, lang));
}

function Notes({ notes }: { notes: string[] }) {
  if (notes.length === 0) return null;
  return (
    <PrivateNote tone="ok">
      {notes.map((note) => (
        <p key={note}>{note}</p>
      ))}
    </PrivateNote>
  );
}

function WatsonStep({ p }: { p: StepProps }) {
  const { game } = p;
  const watson = game.players.find((player) => player.roleKey === "watson" && player.alive);
  const selfUsed = Boolean(watson && otherNights(game, "watson").some((action) => action.targetPlayerId === watson.id));
  const { t } = useLang();
  return (
    <RolePickStep
      p={p}
      roleKey="watson"
      type="watson"
      roleFa="نجات واتسون"
      roleEn="Watson save"
      eligible={(player) => player.alive && !(player.id === watson?.id && selfUsed)}
      extra={selfUsed ? <PrivateNote>{t("watsonSelfUsed")}</PrivateNote> : null}
    />
  );
}

function LecterStep({ p }: { p: StepProps }) {
  const { game } = p;
  const { t } = useLang();
  const lecter = game.players.find((player) => player.roleKey === "lecter" && player.alive);
  const selfUsed = Boolean(
    lecter && lecterSelfSaved(game.actions.filter((action) => action.dayNumber !== game.currentDay), lecter.id),
  );
  return (
    <RolePickStep
      p={p}
      roleKey="lecter"
      type="lecter"
      roleFa="نجات لکتر"
      roleEn="Lecter save"
      eligible={(player) => player.alive && player.faction === "mafia" && !(player.id === lecter?.id && selfUsed)}
      extra={selfUsed ? <PrivateNote>{t("lecterSelfUsed")}</PrivateNote> : null}
    />
  );
}

function MatadorStep({ p }: { p: StepProps }) {
  const { t, name, pick } = useLang();
  const targetId = tonightTarget(p.game.actions, p.game.currentDay, "matador");
  const target = p.game.players.find((player) => player.id === targetId);
  return (
    <RolePickStep
      p={p}
      roleKey="matador"
      type="matador"
      roleFa="ماتادور"
      roleEn="Matador block"
      eligible={(player) => player.alive && player.faction !== "mafia"}
      extra={
        target ? (
          <PrivateNote tone="warn">
            {name(target.user)} ({pick(target.roleName, target.roleNameEn)}) {t("cannotActTonightShort")}
            <CancelledLine game={p.game} playerId={target.id} />
          </PrivateNote>
        ) : null
      }
    />
  );
}

function LeonStep({ p }: { p: StepProps }) {
  const { t, n, lang } = useLang();
  const leon = p.game.players.find((player) => player.roleKey === "leon" && player.alive);
  const left = Math.max(0, 2 - leonShotsUsed(p.game));
  return (
    <RolePickStep
      p={p}
      roleKey="leon"
      type="leon"
      roleFa="شلیک لئون"
      roleEn="Leon shot"
      cancelOnRetap
      eligible={(player) => player.alive && player.id !== leon?.id}
      record={(player) => recordLeonShotAction(p.game.id, player.id)}
      extra={
        <>
          <p className="px-1 text-sm text-muted">
            {t("shotsLeft")}: {n(left)}
          </p>
          <Notes notes={resolveNotes(p.game, /leon|citizen hit|lecter|shield/i, lang)} />
        </>
      }
    />
  );
}

function KaneStep({ p }: { p: StepProps }) {
  const { lang } = useLang();
  const kane = p.game.players.find((player) => player.roleKey === "kane" && player.alive);
  return (
    <RolePickStep
      p={p}
      roleKey="kane"
      type="kane"
      roleFa="کین نشست با"
      roleEn="Kane sat with"
      cancelOnRetap
      eligible={(player) => player.alive && player.id !== kane?.id}
      extra={<Notes notes={resolveNotes(p.game, /kane/i, lang)} />}
    />
  );
}

function DetectiveStep({ p }: { p: StepProps }) {
  const { t } = useLang();
  const detective = p.game.players.find((player) => player.roleKey === "detective" && player.alive);
  return (
    <RolePickStep
      p={p}
      roleKey="detective"
      type="detective"
      roleFa="استعلام کارآگاه"
      roleEn="Detective check"
      eligible={(player) => player.alive && player.id !== detective?.id}
      record={(player) => {
        const positive = detectiveReadsMafia(player);
        return recordStageAction(
          p.game.id,
          "detective",
          `Detective check → ${personName(player.user, "en")} (${positive ? "positive" : "negative"})`,
          player.id,
          JSON.stringify({ result: positive ? "positive" : "negative" }),
          `استعلام کارآگاه ← ${personName(player.user, "fa")} (${positive ? "مثبت" : "منفی"})`,
        );
      }}
      center={(target) =>
        target ? (
          <TableCenter
            title={t("answer")}
            value={detectiveReadsMafia(target) ? t("detectivePositive") : t("detectiveNegative")}
            tone={detectiveReadsMafia(target) ? "mafia" : "citizen"}
          />
        ) : p.skipped ? (
          <TableCenter value={p.copy.none} tone="muted" />
        ) : (
          <TableCenter title={t("tapASeat")} />
        )
      }
      extra={<p className="px-1 text-sm text-muted">{t("detectiveHow")}</p>}
    />
  );
}

function ConstantineStep({ p }: { p: StepProps }) {
  const { t } = useLang();
  const hasDead = p.game.players.some((player) => !player.alive);
  if (!hasDead && roleState(p.game, "constantine", p.lineFor).living) {
    return (
      <>
        <SayCard lines={p.copy.say} after={p.copy.after} />
        <PrivateNote>{t("nobodyOutYet")}</PrivateNote>
      </>
    );
  }
  return (
    <RolePickStep
      p={p}
      roleKey="constantine"
      type="constantine"
      roleFa="کنستانتین"
      roleEn="Constantine"
      cancelOnRetap
      eligible={(player) => !player.alive}
    />
  );
}

function NostradamusStep({ p }: { p: StepProps }) {
  const { t, n } = useLang();
  const { game } = p;
  const state = roleState(game, "nostradamus", p.lineFor);
  const recorded = tonightAction(game.actions, game.currentDay, "nostradamus");
  const saved = parseNostradamusChoice(recorded);
  const [pickIds, setPickIds] = useState<string[]>(saved?.pickIds ?? []);
  const [side, setSide] = useState<"citizen" | "mafia" | null>(saved?.side ?? null);
  const nostradamus = state.living;
  const say = <SayCard lines={p.copy.say} after={p.copy.after} />;

  if (state.line !== "record" || !nostradamus) {
    return (
      <>
        {say}
        <GoneNote />
      </>
    );
  }

  const picks = pickIds
    .map((id) => game.players.find((player) => player.id === id))
    .filter((player): player is Player => Boolean(player));
  const mafiaCount = picks.filter((player) => nostradamusCountsAsMafia(player)).length;
  const forced = mafiaCount >= 2;
  const chosen = forced ? "mafia" : side;

  const toggle = (player: Player) => {
    if (saved) return;
    setPickIds((ids) => {
      if (ids.includes(player.id)) return ids.filter((id) => id !== player.id);
      if (ids.length >= 3) return ids;
      return [...ids, player.id];
    });
  };

  return (
    <>
      {say}
      <Ask holder={nostradamus}>{t("nostradamusPicks")}</Ask>
      <SeatTable
        players={game.players}
        look={(player) => ({
          enabled: player.alive && player.id !== nostradamus.id && (!saved || pickIds.includes(player.id)),
          selected: pickIds.includes(player.id),
        })}
        onPick={toggle}
        pendingId={p.pendingId}
        center={
          <TableCenter
            title={t("nostradamusPicked")}
            value={n(pickIds.length)}
            tone={pickIds.length === 3 ? "accent" : "muted"}
          />
        }
      />
      {pickIds.length > 0 ? (
        <PrivateNote>
          <p>
            {t("nostradamusMafiaCount")}: {n(mafiaCount)}
          </p>
          {forced ? <p className="mt-1">{t("nostradamusForcedMafia")}</p> : null}
        </PrivateNote>
      ) : null}
      {pickIds.length > 0 && !forced ? (
        <>
          <p className="px-1 text-[15px] font-semibold">{t("nostradamusSide")}</p>
          <Segmented
            value={side}
            onChange={setSide}
            options={[
              { value: "citizen", label: t("citizen"), disabled: Boolean(saved) },
              { value: "mafia", label: t("mafia"), disabled: Boolean(saved) },
            ]}
          />
        </>
      ) : null}
      {saved ? (
        <PrivateNote tone="ok">
          <p>
            {t("nostradamusSide")}: {saved.side === "mafia" ? t("mafia") : t("citizen")}
            {saved.forced ? ` · ${t("nostradamusForcedMafia")}` : ""}
          </p>
          <Button
            variant="secondary"
            size="sm"
            className="mt-2"
            onClick={() => {
              p.act(() => clearTonightAction(game.id, "nostradamus"));
              setPickIds([]);
              setSide(null);
            }}
          >
            {t("clearPick")}
          </Button>
        </PrivateNote>
      ) : (
        <Button
          size="lg"
          disabled={pickIds.length !== 3 || !chosen}
          onClick={() =>
            p.act(async () => {
              const result = await recordNostradamusAction(game.id, pickIds, chosen ?? undefined);
              if (result && "error" in result) return result;
            })
          }
        >
          {t("nostradamusSaveSide")}
        </Button>
      )}
    </>
  );
}

function ZodiacStep({ p }: { p: StepProps }) {
  const { lang, t } = useLang();
  const rules = zodiacRulesFromSnapshot(p.game.scenarioSnapshot);
  const zodiac = p.game.players.find((player) => player.roleKey === "zodiac" && player.alive);
  if (p.stage.n === 0) {
    return (
      <>
        <SayCard lines={p.copy.say} after={p.copy.after} />
        <PrivateNote>
          <p>{zodiacDescription(rules, lang)}</p>
          <p className="mt-1 text-muted">{t("introNoShot")}</p>
        </PrivateNote>
      </>
    );
  }
  return (
    <RolePickStep
      p={p}
      roleKey="zodiac"
      type="zodiac"
      roleFa="شلیک زودیاک"
      roleEn="Zodiac shot"
      cancelOnRetap
      eligible={(player) => player.alive && player.id !== zodiac?.id}
      extra={<Notes notes={resolveNotes(p.game, /zodiac/i, lang)} />}
    />
  );
}

function JackStep({ p }: { p: StepProps }) {
  const { t, n, name } = useLang();
  const { game } = p;
  const state = roleState(game, "jack", p.lineFor);
  const living = game.players.filter((player) => player.alive);
  const curses = jackCurseRound(game.actions, living, game.currentDay);
  const byId = byIdOf(game);
  const say = <SayCard lines={p.copy.say} after={p.copy.after} />;
  if (state.line !== "record" || !state.living) {
    return (
      <>
        {say}
        <GoneNote />
      </>
    );
  }
  if (state.blocked) {
    return (
      <>
        {say}
        <BlockedNote blocked={state.blocked} game={game} />
      </>
    );
  }
  if (state.spent) {
    return (
      <>
        {say}
        <SpentNote roleKey="jack" />
      </>
    );
  }
  const eligible = new Set(curses.eligibleIds.filter((id) => id !== state.living?.id));
  const target = curses.tonightId ? byId.get(curses.tonightId) : undefined;
  return (
    <>
      {say}
      <Ask holder={state.living}>{p.copy.ask}</Ask>
      <SeatTable
        players={game.players}
        look={(player) => ({
          enabled: player.alive && (eligible.has(player.id) || player.id === curses.tonightId),
          selected: player.id === curses.tonightId,
        })}
        onPick={(player) => {
          if (player.id === curses.tonightId) return;
          p.act(() => recordJackCurseAction(game.id, player.id), player.id);
        }}
        pendingId={p.pendingId}
        center={<PickCenter target={target} skipped={false} />}
      />
      {curses.newRound ? <PrivateNote>{t("jackNewRound")}</PrivateNote> : null}
      {curses.nights.length > 0 ? (
        <div className="rounded-2xl border border-line px-4 py-3">
          <p className="text-sm font-bold text-muted">
            {t("curseHistory")} · {t("round")} {n(curses.round)}
          </p>
          <ul className="mt-1 space-y-0.5 text-[15px]">
            {curses.nights.map((row) => (
              <li key={`${row.day}-${row.playerId}`} className="flex justify-between gap-2">
                <span className="text-muted">
                  {t("night")} {n(row.day)}
                </span>
                <span>{name(byId.get(row.playerId)?.user)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}

function GunnerStep({ p }: { p: StepProps }) {
  const { t, n } = useLang();
  const log = useLog();
  const { game } = p;
  const [bulletPick, setBulletPick] = useState<GunnerBullet | null>(null);
  const state = roleState(game, "gunner", p.lineFor);
  const ammo = gunnerAmmo(game.actions);
  const tonight = tonightAction(game.actions, game.currentDay, "gunner");
  const bulletTonight = tonight ? gunnerBulletType(tonight) : null;
  const targetTonight = tonight?.targetPlayerId ?? null;
  const say = <SayCard lines={p.copy.say} after={p.copy.after} />;
  if (state.line !== "record" || !state.living) {
    return (
      <>
        {say}
        <GoneNote />
      </>
    );
  }
  if (state.blocked) {
    return (
      <>
        {say}
        <BlockedNote blocked={state.blocked} game={game} />
      </>
    );
  }
  if (state.spent) {
    return (
      <>
        {say}
        <SpentNote roleKey="gunner" />
      </>
    );
  }
  const gunner = state.living;
  const bullet: GunnerBullet = bulletPick ?? bulletTonight ?? (ammo.fakeLeft > 0 ? "fake" : "real");
  const target = targetTonight ? game.players.find((player) => player.id === targetTonight) : undefined;
  return (
    <>
      {say}
      <Ask holder={gunner}>{p.copy.ask}</Ask>
      <Segmented
        value={bullet}
        onChange={setBulletPick}
        options={[
          { value: "fake", label: `${t("blankRound")} · ${n(ammo.fakeLeft)}`, disabled: ammo.fakeLeft === 0 },
          { value: "real", label: `${t("realRound")} · ${n(ammo.realLeft)}`, disabled: ammo.realLeft === 0 },
        ]}
      />
      <SeatTable
        players={game.players}
        look={(player) => ({
          enabled: player.alive && !(bullet === "real" && player.id === gunner.id),
          selected: player.id === targetTonight && bullet === bulletTonight,
        })}
        onPick={(player) => {
          if (player.id === targetTonight && bullet === bulletTonight) {
            p.act(() => clearTonightAction(game.id, "gunner"), player.id);
            return;
          }
          p.setSkipped(false);
          const message = log(
            "تفنگدار",
            "Gunner",
            player,
            bullet === "real" ? " (جنگی)" : " (مشقی)",
            bullet === "real" ? " (real)" : " (blank)",
          );
          p.act(
            () =>
              recordStageAction(game.id, "gunner", message.en, player.id, JSON.stringify({ bulletType: bullet }), message.fa),
            player.id,
          );
        }}
        pendingId={p.pendingId}
        center={
          target ? (
            <TableCenter
              title={bulletTonight === "real" ? t("realRound") : t("blankRound")}
              value={<PlayerNameText player={target} />}
              tone="accent"
            />
          ) : (
            <PickCenter skipped={p.skipped} none={p.copy.none} />
          )
        }
      />
      <AnswerRow
        noneLabel={p.copy.none}
        noneActive={p.skipped && !target}
        onNone={() => {
          if (target) p.act(() => clearTonightAction(game.id, "gunner"));
          p.setSkipped(true);
        }}
        canClear={Boolean(target)}
        onClear={() => {
          p.setSkipped(false);
          p.act(() => clearTonightAction(game.id, "gunner"));
        }}
      />
    </>
  );
}

function PlayerNameText({ player }: { player: Player }) {
  const { name } = useLang();
  return <>{name(player.user)}</>;
}

type MainKey = "mafiaShot" | "sixthSense" | "saul";

function MafiaStep({ p }: { p: StepProps }) {
  const { t, lang } = useLang();
  const log = useLog();
  const { game } = p;
  const [chosen, setChosen] = useState<MainKey | null>(null);
  const { options, godfatherBlocked, saulWaiting } = mafiaOptions(game);
  const taken = mafiaMainTonight(game.actions, game.currentDay) as
    | { actionType: string; targetPlayerId?: string | null }
    | undefined;
  const sixth = tonightAction(game.actions, game.currentDay, "sixthSense");
  const guess = sixthSenseGuess(sixth);
  const say = <SayCard lines={p.copy.say} after={p.copy.after} />;
  const byId = byIdOf(game);

  if (godfatherBlocked) {
    return (
      <>
        {say}
        <BlockedNote blocked={godfatherBlocked} game={game} />
      </>
    );
  }
  if (options.length === 0) {
    return (
      <>
        {say}
        <GoneNote />
      </>
    );
  }

  const requested = chosen ?? (taken?.actionType as MainKey | undefined) ?? "mafiaShot";
  const main: MainKey = (options as readonly MainKey[]).includes(requested) ? requested : options[0];
  const targetId = tonightTarget(game.actions, game.currentDay, main);
  const target = targetId ? byId.get(targetId) : undefined;
  const label: Record<MainKey, string> = {
    mafiaShot: t("mafiaShot"),
    sixthSense: t("sixthSense"),
    saul: t("purchase"),
  };
  const labelFa: Record<MainKey, string> = { mafiaShot: "شلیک مافیا", sixthSense: "حس ششم", saul: "خرید ساول" };
  const labelEn: Record<MainKey, string> = { mafiaShot: "Mafia shot", sixthSense: "Sixth sense", saul: "Saul purchase" };

  return (
    <>
      {say}
      <Ask>{p.copy.ask}</Ask>
      {options.length > 1 ? (
        <Segmented
          value={main}
          onChange={(value) => setChosen(value)}
          options={options.map((key) => ({ value: key, label: label[key] }))}
        />
      ) : null}
      <SeatTable
        players={game.players}
        look={(player) => ({
          enabled: player.alive && (main !== "saul" || player.faction !== "mafia"),
          selected: player.id === targetId,
        })}
        onPick={(player) => {
          if (player.id === targetId) return;
          p.setSkipped(false);
          const message = log(labelFa[main], labelEn[main], player);
          p.act(() => recordStageAction(game.id, main, message.en, player.id, undefined, message.fa), player.id);
        }}
        pendingId={p.pendingId}
        center={
          target ? (
            <TableCenter title={label[main]} value={<PlayerNameText player={target} />} tone="accent" />
          ) : (
            <PickCenter skipped={p.skipped} none={p.copy.none} />
          )
        }
      />
      {main === "sixthSense" && target ? (
        <div className="space-y-2">
          <p className="px-1 text-[15px] font-semibold">{t("sixthSenseResult")}</p>
          <Segmented
            value={guess}
            onChange={(value) => {
              const message = log(
                value === "correct" ? "حس ششم درست" : "حس ششم غلط",
                value === "correct" ? "Sixth sense correct" : "Sixth sense wrong",
                target,
              );
              p.act(() =>
                recordStageAction(
                  game.id,
                  "sixthSense",
                  message.en,
                  target.id,
                  JSON.stringify({ result: value }),
                  message.fa,
                ),
              );
            }}
            options={[
              { value: "correct", label: t("guessCorrect") },
              { value: "wrong", label: t("guessWrong") },
            ]}
          />
        </div>
      ) : null}
      <AnswerRow
        noneLabel={p.copy.none}
        noneActive={p.skipped && !taken}
        onNone={() => {
          if (taken) p.act(() => clearTonightAction(game.id, taken.actionType));
          p.setSkipped(true);
        }}
        canClear={Boolean(taken)}
        onClear={() => {
          p.setSkipped(false);
          if (taken) p.act(() => clearTonightAction(game.id, taken.actionType));
        }}
      />
      {saulWaiting ? <PrivateNote>{t("purchaseLocked")}</PrivateNote> : null}
      {main === "saul" ? <Notes notes={resolveNotes(game, /saul|purchase/i, lang)} /> : null}
    </>
  );
}

function IntroOrderStep({ p, side }: { p: StepProps; side: "mafia" | "town" }) {
  const { t, n, name, pick } = useLang();
  const living = p.game.players.filter((player) => player.alive);
  const order = side === "mafia" ? mafiaLikeOrder(living) : townLikeOrder(living);
  const rank = new Map(order.map((player, index) => [player.id, index + 1]));
  return (
    <>
      <SayCard lines={p.copy.say} after={p.copy.after} />
      <SeatTable
        players={p.game.players}
        look={(player) => ({
          enabled: false,
          mark: rank.has(player.id) ? "warn" : undefined,
          badge: rank.has(player.id) ? n(rank.get(player.id)!) : undefined,
        })}
        center={<TableCenter title={side === "mafia" ? t("likeOrder") : t("thumbsOrder")} value={n(order.length)} />}
      />
      {order.length > 0 ? (
        <ol className="space-y-1.5">
          {order.map((player, index) => (
            <li key={player.id} className="flex items-center gap-3 rounded-2xl border border-line bg-card px-3 py-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-warn text-sm font-bold text-black">
                {n(index + 1)}
              </span>
              <span className="min-w-0 flex-1 truncate font-semibold">{pick(player.roleName, player.roleNameEn)}</span>
              <span className="truncate text-sm text-muted">
                {name(player.user)} · {t("seat")} {n(player.seatNumber)}
              </span>
            </li>
          ))}
        </ol>
      ) : null}
    </>
  );
}

function FaceChangeStep({ p }: { p: StepProps }) {
  const { t, name, lang } = useLang();
  const { game } = p;
  const byId = byIdOf(game);
  const [outside, setOutside] = useState<string | null>(
    () => [...dayExit(game).votedOutIds, ...removedToday(game)].find((id) => byId.get(id)?.alive === false) ?? null,
  );
  const [inside, setInside] = useState<string | null>(null);
  const used = game.actions.find((action) => action.actionType === "faceChange");
  if (used) {
    return (
      <>
        <PrivateNote tone="ok" title={t("faceOffDone")}>
          {lang === "fa" ? used.message : used.messageEn}
        </PrivateNote>
        <Button variant="secondary" onClick={() => p.act(() => resetFaceChangeAction(game.id))}>
          {t("undoFaceOff")}
        </Button>
      </>
    );
  }
  const phase = outside ? "inside" : "outside";
  return (
    <>
      <Ask>{phase === "outside" ? t("faceOffPickOut") : t("faceOffPickIn")}</Ask>
      <SeatTable
        players={game.players}
        look={(player) => ({
          enabled: phase === "outside" ? !player.alive : player.alive || player.id === outside,
          selected: player.id === outside || player.id === inside,
        })}
        onPick={(player) => {
          if (player.id === outside) {
            setOutside(null);
            setInside(null);
            return;
          }
          if (phase === "outside") setOutside(player.id);
          else setInside(player.id === inside ? null : player.id);
        }}
        center={
          <TableCenter
            title={t("swap")}
            value={`${outside ? name(byId.get(outside)?.user) : "؟"} ⇄ ${inside ? name(byId.get(inside)?.user) : "؟"}`}
          />
        }
      />
      <Button
        disabled={!outside || !inside}
        onClick={() => {
          if (!outside || !inside) return;
          p.act(() => swapRolesAction(game.id, outside, inside));
        }}
      >
        {t("swapRoles")}
      </Button>
    </>
  );
}

const PICK_ROWS: { type: string; key: Parameters<ReturnType<typeof useLang>["t"]>[0] }[] = [
  { type: "mafiaShot", key: "mafiaShot" },
  { type: "sixthSense", key: "sixthSense" },
  { type: "saul", key: "purchase" },
  { type: "lecter", key: "playLecter" },
  { type: "matador", key: "playMatador" },
  { type: "watson", key: "playWatson" },
  { type: "leon", key: "playLeon" },
  { type: "kane", key: "playKane" },
  { type: "detective", key: "playDetective" },
  { type: "constantine", key: "playConstantine" },
  { type: "gunner", key: "gunnerGave" },
  { type: "jack", key: "playJack" },
  { type: "zodiac", key: "playZodiac" },
];

function NightEndStep({ p }: { p: StepProps }) {
  const { t, name, lang, pick } = useLang();
  const { game } = p;
  const preview = resolveNight(game.actions, game.players, game.currentDay, zodiacRulesFromSnapshot(game.scenarioSnapshot));
  const picks = tonightPicks(game.actions, game.currentDay);
  const byId = byIdOf(game);
  const blocks = nightDisables(game.actions, game.players, game.currentDay);
  const leave = new Set(preview.leaveIds);
  const back = new Set(preview.returnIds);
  const shield = new Set(preview.shieldBreakIds);
  const names = (ids: string[]) => ids.map((id) => name(byId.get(id)?.user)).join("، ");
  return (
    <>
      <SeatTable
        players={game.players}
        look={(player) => ({
          enabled: false,
          mark: leave.has(player.id) ? "danger" : shield.has(player.id) ? "warn" : undefined,
          selected: back.has(player.id),
        })}
        center={
          <TableCenter
            title={t("tomorrowMorning")}
            value={
              preview.leaveIds.length
                ? names(preview.leaveIds)
                : t("nobodyLeaves")
            }
            tone={preview.leaveIds.length ? "mafia" : "citizen"}
          />
        }
      />
      <PrivateNote title={t("tomorrowMorning")}>
        <p>
          <span className="font-bold text-mafia">{t("leaves")}:</span>{" "}
          {preview.leaveIds.length ? names(preview.leaveIds) : t("nobody")}
        </p>
        {preview.returnIds.length ? (
          <p>
            <span className="font-bold text-citizen">{t("returns")}:</span> {names(preview.returnIds)}
          </p>
        ) : null}
        {preview.shieldBreakIds.length ? (
          <p>
            <span className="font-bold text-warn">{t("shieldBreaks")}:</span> {names(preview.shieldBreakIds)}
          </p>
        ) : null}
      </PrivateNote>
      {blocks.length ? (
        <PrivateNote tone="warn" title={t("cancelledTonight")}>
          <ul className="space-y-1.5">
            {blocks.map((hit) => {
              const player = byId.get(hit.id);
              return (
                <li key={hit.id}>
                  <span className="font-bold">{name(player?.user)}</span>
                  {player ? ` (${pick(player.roleName, player.roleNameEn)})` : null} —{" "}
                  {hit.source === "handcuffs" ? t("blockedByHandcuffs") : t("blockedByMatador")}
                  <CancelledLine game={game} playerId={hit.id} />
                </li>
              );
            })}
          </ul>
        </PrivateNote>
      ) : null}
      <div className="rounded-2xl border border-line px-4 py-3">
        <p className="text-sm font-bold text-muted">{t("why")}</p>
        <ul className="mt-1 list-disc space-y-1 ps-5 text-[15px] leading-7">
          {preview.notes.map((note) => (
            <li key={note}>{nightNoteText(note, lang)}</li>
          ))}
        </ul>
      </div>
      <div className="rounded-2xl border border-line px-4 py-3">
        <p className="text-sm font-bold text-muted">{t("recordedTonight")}</p>
        <ul className="mt-1 space-y-0.5 text-[15px]">
          {PICK_ROWS.filter((row) => picks.has(row.type)).map((row) => (
            <li key={row.type} className="flex justify-between gap-3">
              <span className="text-muted">{t(row.key)}</span>
              <span className="truncate font-semibold">{name(byId.get(picks.get(row.type)!)?.user)}</span>
            </li>
          ))}
          {PICK_ROWS.every((row) => !picks.has(row.type)) ? <li className="text-muted">{t("nothingRecorded")}</li> : null}
        </ul>
      </div>
    </>
  );
}

export function NightStep({ step, p }: { step: StepKey; p: StepProps }) {
  switch (step) {
    case "faceChange":
      return <FaceChangeStep p={p} />;
    case "nostradamus":
      return <NostradamusStep p={p} />;
    case "jack":
      return <JackStep p={p} />;
    case "zodiac":
      return <ZodiacStep p={p} />;
    case "mafiaIntro":
      return <IntroOrderStep p={p} side="mafia" />;
    case "townIntro":
      return <IntroOrderStep p={p} side="town" />;
    case "mafia":
      return <MafiaStep p={p} />;
    case "lecter":
      return <LecterStep p={p} />;
    case "matador":
      return <MatadorStep p={p} />;
    case "watson":
      return <WatsonStep p={p} />;
    case "leon":
      return <LeonStep p={p} />;
    case "kane":
      return <KaneStep p={p} />;
    case "detective":
      return <DetectiveStep p={p} />;
    case "constantine":
      return <ConstantineStep p={p} />;
    case "gunner":
      return <GunnerStep p={p} />;
    case "nightEnd":
      return <NightEndStep p={p} />;
    default:
      return null;
  }
}
