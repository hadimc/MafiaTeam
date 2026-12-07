"use client";

import { useEffect, useState } from "react";
import { useLang } from "@/lib/lang";
import { unlockTimerAudio, useTimerSound } from "@/lib/timerAudio";
import { Button, Icon, Segmented } from "@/components/ui";
import type { Player } from "./types";

/** Lines the narrator reads to the table. */
export function SayCard({ lines, after }: { lines: string[]; after?: string | null }) {
  const { t } = useLang();
  if (lines.length === 0) return null;
  return (
    <div className="rounded-3xl border border-accent/30 bg-accent/10 px-4 py-3.5">
      <p className="flex items-center gap-1.5 text-sm font-bold text-accent">
        <Icon name="mic" className="h-4 w-4" />
        {t("readAloud")}
      </p>
      {lines.map((line) => (
        <p key={line} className="mt-1.5 text-[19px] font-semibold leading-8">
          «{line}»
        </p>
      ))}
      {after ? (
        <p className="mt-2 border-t border-accent/20 pt-2 text-[15px] text-muted">
          {t("thenSay")} «{after}»
        </p>
      ) : null}
    </div>
  );
}

/** Narrator-only guidance. */
export function PrivateNote({
  children,
  tone = "muted",
  title,
}: {
  children: React.ReactNode;
  tone?: "muted" | "warn" | "danger" | "ok";
  title?: React.ReactNode;
}) {
  const { t } = useLang();
  const cls = {
    muted: "border-line bg-raised/60",
    warn: "border-warn/40 bg-warn/10",
    danger: "border-danger/40 bg-danger/10",
    ok: "border-citizen/35 bg-citizen/10",
  }[tone];
  const titleCls = { muted: "text-muted", warn: "text-warn", danger: "text-danger", ok: "text-citizen" }[tone];
  return (
    <div className={`rounded-2xl border px-4 py-3 ${cls}`}>
      <p className={`flex items-center gap-1.5 text-sm font-bold ${titleCls}`}>
        <Icon name="eyeOff" className="h-4 w-4" />
        {title ?? t("onlyForYou")}
      </p>
      <div className="mt-1 text-[15px] leading-7">{children}</div>
    </div>
  );
}

export function RoleChip({ player }: { player?: Player | null }) {
  const { name, n, t } = useLang();
  if (!player) return null;
  return (
    <span
      className={`inline-flex max-w-[55%] items-center gap-1.5 rounded-full border px-2 py-1 text-sm font-semibold ${
        player.alive ? "border-accent/40 bg-accent/12 text-ink" : "border-line bg-raised text-muted"
      }`}
    >
      <span className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-accent px-1 text-xs font-bold text-accent-ink">
        {n(player.seatNumber)}
      </span>
      <span translate="no" className="notranslate truncate">
        {name(player.user)}
      </span>
      {player.alive ? null : <span className="shrink-0 text-xs">· {t("outShort")}</span>}
    </span>
  );
}

export function Ask({ children, holder }: { children: React.ReactNode; holder?: Player | null }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-lg font-bold leading-7">{children}</h2>
      <RoleChip player={holder} />
    </div>
  );
}

/** A one-tap answer that stays highlighted once chosen. */
export function ChoiceButton({
  active,
  onClick,
  children,
}: {
  active?: boolean;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={Boolean(active)}
      className={`min-h-12 flex-1 rounded-2xl border px-3 text-[15px] font-semibold ${
        active ? "border-accent bg-accent/15 text-accent" : "border-line bg-raised text-ink"
      }`}
    >
      {active ? <Icon name="check" className="me-1 inline h-4 w-4" /> : null}
      {children}
    </button>
  );
}

/** "Nobody" + "Clear" row under the table. */
export function AnswerRow({
  noneLabel,
  noneActive,
  onNone,
  onClear,
  canClear,
}: {
  noneLabel?: string;
  noneActive?: boolean;
  onNone?: () => void;
  onClear?: () => void;
  canClear?: boolean;
}) {
  const { t } = useLang();
  if (!noneLabel && !canClear) return null;
  return (
    <div className="flex gap-2">
      {noneLabel ? (
        <ChoiceButton active={noneActive} onClick={onNone}>
          {noneLabel}
        </ChoiceButton>
      ) : null}
      {canClear ? (
        <button
          type="button"
          onClick={onClear}
          className="min-h-12 rounded-2xl border border-line px-4 text-[15px] font-semibold text-muted"
        >
          {t("clearPick")}
        </button>
      ) : null}
    </div>
  );
}

export function TalkClock({ seconds = 60 }: { seconds?: number }) {
  const { t, n } = useLang();
  const [total, setTotal] = useState(seconds);
  const [left, setLeft] = useState(seconds);
  const [run, setRun] = useState(false);
  useTimerSound(left, run);

  useEffect(() => {
    if (!run) return;
    const id = window.setInterval(() => {
      setLeft((value) => {
        if (value <= 1) {
          window.clearInterval(id);
          setRun(false);
          return 0;
        }
        return value - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [run]);

  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");
  const urgent = run && left <= 10;

  return (
    <div className="space-y-3 rounded-3xl border border-line bg-card p-3">
      <Segmented
        value={String(total)}
        options={[
          { value: "60", label: t("oneMinute") },
          { value: "30", label: t("thirtySeconds") },
        ]}
        onChange={(value) => {
          const next = Number(value);
          setTotal(next);
          setLeft(next);
          setRun(false);
        }}
      />
      <p
        dir="ltr"
        className={`num text-center text-5xl font-bold ${left === 0 ? "text-danger" : urgent ? "text-warn" : "text-ink"}`}
      >
        {n(`${mm}:${ss}`)}
      </p>
      <div className="grid grid-cols-[2fr_1fr] gap-2">
        <Button
          onClick={() => {
            unlockTimerAudio();
            if (left === 0) {
              setLeft(total);
              setRun(true);
              return;
            }
            setRun((value) => !value);
          }}
          variant={run ? "secondary" : "primary"}
        >
          <Icon name={run ? "pause" : "play"} className="h-5 w-5" />
          {run ? t("pause") : left === 0 ? t("again") : t("start")}
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            setRun(false);
            setLeft(total);
          }}
        >
          <Icon name="reset" className="h-5 w-5" />
          {t("reset")}
        </Button>
      </div>
    </div>
  );
}
