"use client";

import { useLang } from "@/lib/lang";
import type { Player } from "./types";

export type SeatLook = {
  /** Can be tapped in this step. */
  enabled: boolean;
  /** Current answer. */
  selected?: boolean;
  /** Secondary highlight, e.g. the person speaking or a defender. */
  mark?: "speaker" | "warn" | "danger";
  /** Tiny label over the seat, e.g. "✓" or "۱". */
  badge?: string;
};

const RING = {
  citizen: "ring-citizen",
  mafia: "ring-mafia",
  independent: "ring-indie",
} as const;

export function SeatTable({
  players,
  look,
  onPick,
  center,
  showRoles = true,
  pendingId,
}: {
  players: Player[];
  look: (player: Player) => SeatLook;
  onPick?: (player: Player) => void;
  center?: React.ReactNode;
  showRoles?: boolean;
  pendingId?: string | null;
}) {
  const { name, n, pick } = useLang();
  const seats = [...players].sort((a, b) => a.seatNumber - b.seatNumber);
  const count = seats.length;
  const tall = count > 10;
  const size = count <= 10 ? 52 : count <= 14 ? 44 : 40;
  const seatWidth = tall ? 66 : 76;

  return (
    <div className="relative mx-auto w-full max-w-[400px]" style={{ aspectRatio: tall ? "1 / 1.18" : "1 / 1.08" }}>
      <div className="absolute inset-x-[21%] inset-y-[20%] flex items-center justify-center rounded-[50%] border border-line bg-raised/50 px-3 text-center">
        {center}
      </div>
      {seats.map((player, index) => {
        const angle = -Math.PI / 2 + (index * 2 * Math.PI) / count;
        const x = 50 + 40 * Math.cos(angle);
        const y = 50 + (tall ? 42 : 41) * Math.sin(angle);
        const state = look(player);
        const label = name(player.user);
        const role = pick(player.roleName, player.roleNameEn);
        const fill = state.selected
          ? "bg-accent text-accent-ink"
          : player.alive
            ? "bg-card text-ink"
            : "border-2 border-dashed border-line bg-transparent text-muted";
        const ring = state.selected
          ? "ring-4 ring-accent/40"
          : state.mark === "speaker" || state.mark === "warn"
            ? "ring-4 ring-warn"
            : state.mark === "danger"
              ? "ring-4 ring-danger"
              : player.alive
                ? `ring-2 ${showRoles ? RING[player.faction] : "ring-line"}`
                : "";
        return (
          <button
            key={player.id}
            type="button"
            disabled={!state.enabled || !onPick}
            onClick={() => onPick?.(player)}
            aria-pressed={state.selected}
            aria-label={`${n(player.seatNumber)} ${label}`}
            className={`absolute flex flex-col items-center disabled:cursor-default ${
              state.enabled || state.selected || state.mark ? "" : "opacity-35"
            }`}
            style={{ left: `${x}%`, top: `${y}%`, width: seatWidth, transform: `translate(-50%, -${size / 2}px)` }}
          >
            <span
              className={`relative flex items-center justify-center rounded-full text-lg font-bold transition ${fill} ${ring} ${
                pendingId === player.id ? "animate-pulse" : ""
              }`}
              style={{ width: size, height: size }}
            >
              {n(player.seatNumber)}
              {state.badge ? (
                <span className="absolute -top-1.5 -end-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-warn px-1 text-[11px] font-bold text-black">
                  {state.badge}
                </span>
              ) : null}
            </span>
            <span
              translate="no"
              className={`notranslate mt-1 block w-full truncate text-center text-[12px] font-semibold leading-4 ${
                player.alive ? "text-ink" : "text-muted line-through"
              }`}
            >
              {label}
            </span>
            {showRoles ? (
              <span className="block w-full truncate text-center text-[10.5px] leading-[14px] text-muted">{role}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/** Center of the table: a short title and value. */
export function TableCenter({
  title,
  value,
  tone = "ink",
}: {
  title?: React.ReactNode;
  value?: React.ReactNode;
  tone?: "ink" | "accent" | "mafia" | "citizen" | "muted";
}) {
  const color = {
    ink: "text-ink",
    accent: "text-accent",
    mafia: "text-mafia",
    citizen: "text-citizen",
    muted: "text-muted",
  }[tone];
  return (
    <div className="min-w-0">
      {title ? <p className="text-xs font-semibold text-muted">{title}</p> : null}
      {value ? <p className={`mt-0.5 text-lg font-bold leading-6 ${color}`}>{value}</p> : null}
    </div>
  );
}
