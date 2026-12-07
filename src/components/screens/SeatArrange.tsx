"use client";

import { useRef, useState } from "react";
import { useLang } from "@/lib/lang";
import { Icon, Note } from "@/components/ui";
import { TableCenter } from "@/components/narrator/SeatTable";
import { reorderSeatsAction } from "@/server/actions/events";

type SeatPerson = {
  userId: string;
  seatNumber?: number | null;
  user: { displayName: string; displayNameEn: string };
};

type Drag =
  | { kind: "person"; id: string; x: number; y: number; target: number | null }
  | { kind: "rotate"; last: number; turn: number };

type Press = { pointerId: number; x: number; y: number; angle: number; id: string | null; active: boolean };

const TAU = Math.PI * 2;
/** Pixels a press must travel before it counts as a drag rather than a tap. */
const DRAG_SLOP = 6;

function orderedIds(people: SeatPerson[]) {
  return [...people]
    .sort((a, b) => {
      const sa = a.seatNumber && a.seatNumber > 0 ? a.seatNumber : Number.MAX_SAFE_INTEGER;
      const sb = b.seatNumber && b.seatNumber > 0 ? b.seatNumber : Number.MAX_SAFE_INTEGER;
      return sa - sb;
    })
    .map((row) => row.userId);
}

function wrapAngle(angle: number) {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

function mod(value: number, count: number) {
  return ((value % count) + count) % count;
}

/** Let the moderator match app seats to how people actually sat at the table. */
export function SeatArrange({ eventId, people }: { eventId: string; people: SeatPerson[] }) {
  const { t, n, name } = useLang();
  const serverIds = orderedIds(people);
  const serverKey = serverIds.join(",");
  const [local, setLocal] = useState({ key: serverKey, ids: serverIds });
  if (local.key !== serverKey) setLocal({ key: serverKey, ids: serverIds });
  const ids = local.key === serverKey ? local.ids : serverIds;
  const byId = new Map(people.map((row) => [row.userId, row]));

  const [selected, setSelected] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const press = useRef<Press | null>(null);
  const dragged = useRef(false);
  const box = useRef<HTMLDivElement>(null);

  const count = ids.length;
  const tall = count > 10;
  const size = count <= 10 ? 52 : count <= 14 ? 44 : 40;
  const seatWidth = tall ? 66 : 76;
  const ry = tall ? 42 : 41;
  const step = TAU / count;
  const spin = drag?.kind === "rotate" ? drag.turn : 0;
  const shift = Math.round(spin / step);

  function updateDrag(next: Drag | null) {
    dragRef.current = next;
    setDrag(next);
  }

  function commit(next: string[]) {
    const fallback = { key: serverKey, ids: serverIds };
    setFailed(false);
    setLocal({ key: serverKey, ids: next });
    void reorderSeatsAction(eventId, next).then((result) => {
      if ("error" in result) {
        setLocal(fallback);
        setFailed(true);
      }
    });
  }

  function swap(a: string, b: string) {
    if (a === b) return;
    commit(ids.map((id) => (id === a ? b : id === b ? a : id)));
  }

  /** Move everyone `k` seats clockwise around the table. */
  function rotate(k: number) {
    const by = mod(k, count);
    if (!by) return;
    commit(ids.map((_, index) => ids[mod(index - by, count)]));
  }

  function point(event: React.PointerEvent) {
    const rect = box.current!.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const nx = (x - rect.width / 2) / (rect.width * 0.4);
    const ny = (y - rect.height / 2) / ((rect.height * ry) / 100);
    return { x, y, angle: Math.atan2(ny, nx), radius: Math.hypot(nx, ny) };
  }

  function seatAt(angle: number, radius: number) {
    if (radius < 0.45) return null;
    return mod(Math.round((angle + Math.PI / 2) / step), count);
  }

  function onPointerDown(event: React.PointerEvent) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const el = (event.target as HTMLElement).closest<HTMLElement>("[data-seat],[data-control]");
    if (el?.dataset.control) return;
    dragged.current = false;
    press.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      angle: point(event).angle,
      id: el?.dataset.seat ?? null,
      active: false,
    };
  }

  function onPointerMove(event: React.PointerEvent) {
    const p = press.current;
    if (!p || p.pointerId !== event.pointerId) return;
    const at = point(event);
    if (!p.active) {
      if (Math.hypot(event.clientX - p.x, event.clientY - p.y) < DRAG_SLOP) return;
      p.active = true;
      dragged.current = true;
      box.current?.setPointerCapture(event.pointerId);
      setSelected(null);
      updateDrag(
        p.id
          ? { kind: "person", id: p.id, x: at.x, y: at.y, target: seatAt(at.angle, at.radius) }
          : { kind: "rotate", last: at.angle, turn: wrapAngle(at.angle - p.angle) },
      );
      return;
    }
    const d = dragRef.current;
    if (d?.kind === "person") updateDrag({ ...d, x: at.x, y: at.y, target: seatAt(at.angle, at.radius) });
    else if (d?.kind === "rotate") updateDrag({ ...d, last: at.angle, turn: d.turn + wrapAngle(at.angle - d.last) });
  }

  function onPointerUp(event: React.PointerEvent) {
    const p = press.current;
    if (!p || p.pointerId !== event.pointerId) return;
    press.current = null;
    const d = dragRef.current;
    updateDrag(null);
    if (d?.kind === "person" && d.target != null) swap(d.id, ids[d.target]);
    else if (d?.kind === "rotate") rotate(Math.round(d.turn / step));
  }

  function onPointerCancel() {
    press.current = null;
    updateDrag(null);
  }

  /** `clicks` is 0 for keyboard activation, which never follows a drag. */
  function tap(id: string, clicks: number) {
    const afterDrag = dragged.current && clicks > 0;
    dragged.current = false;
    if (afterDrag) return;
    if (!selected) setSelected(id);
    else if (selected === id) setSelected(null);
    else {
      swap(selected, id);
      setSelected(null);
    }
  }

  const lifted = drag?.kind === "person" ? byId.get(drag.id) : null;

  return (
    <div className="space-y-3">
      <div>
        <p className="px-1 text-[15px] font-bold">{t("seatTableBeforeDeal")}</p>
        <p className="px-1 text-sm text-muted">{t("seatTableBeforeDealHint")}</p>
      </div>

      <div
        ref={box}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        className={`relative mx-auto w-full max-w-[400px] touch-none select-none ${
          drag?.kind === "rotate" ? "cursor-grabbing" : "cursor-grab"
        }`}
        style={{ aspectRatio: tall ? "1 / 1.18" : "1 / 1.08" }}
      >
        <div className="absolute inset-x-[21%] inset-y-[20%] flex flex-col items-center justify-center gap-2 rounded-[50%] border border-line bg-raised/50 px-3 text-center">
          <TableCenter title={t("seatTableBeforeDeal")} value={n(count)} />
          <div dir="ltr" className="flex gap-2">
            <button
              type="button"
              data-control="rotate"
              aria-label={t("rotateSeatsCounterClockwise")}
              onClick={() => rotate(-1)}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-bg-elev active:bg-raised"
            >
              <Icon name="reset" className="h-5 w-5" />
            </button>
            <button
              type="button"
              data-control="rotate"
              aria-label={t("rotateSeatsClockwise")}
              onClick={() => rotate(1)}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-bg-elev active:bg-raised"
            >
              <Icon name="reset" className="h-5 w-5 -scale-x-100" />
            </button>
          </div>
        </div>

        {ids.map((id, index) => {
          const person = byId.get(id);
          if (!person) return null;
          const angle = -Math.PI / 2 + index * step + spin;
          const seat = mod(index + shift, count) + 1;
          const isLifted = drag?.kind === "person" && drag.id === id;
          const isTarget = drag?.kind === "person" && drag.target === index && !isLifted;
          const isSelected = selected === id;
          return (
            <button
              key={id}
              type="button"
              data-seat={id}
              onClick={(event) => tap(id, event.detail)}
              aria-pressed={isSelected}
              aria-label={`${n(seat)} ${name(person.user)}`}
              className={`absolute flex flex-col items-center ${isLifted ? "opacity-30" : ""}`}
              style={{
                left: `${50 + 40 * Math.cos(angle)}%`,
                top: `${50 + ry * Math.sin(angle)}%`,
                width: seatWidth,
                transform: `translate(-50%, -${size / 2}px)`,
                transition: drag?.kind === "rotate" ? "none" : "left 200ms ease, top 200ms ease",
              }}
            >
              <span
                className={`flex items-center justify-center rounded-full text-lg font-bold transition-colors ${
                  isSelected || isTarget ? "bg-accent text-accent-ink ring-4 ring-accent/40" : "bg-card text-ink ring-2 ring-line"
                }`}
                style={{ width: size, height: size }}
              >
                {n(seat)}
              </span>
              <span
                translate="no"
                className="notranslate mt-1 block w-full truncate text-center text-[12px] font-semibold leading-4"
              >
                {name(person.user)}
              </span>
            </button>
          );
        })}

        {drag?.kind === "person" && lifted ? (
          <div
            aria-hidden
            className="pointer-events-none absolute z-10 flex flex-col items-center"
            style={{ left: drag.x, top: drag.y, width: seatWidth, transform: `translate(-50%, -${size / 2}px)` }}
          >
            <span
              className="flex items-center justify-center rounded-full bg-accent text-lg font-bold text-accent-ink shadow-lg ring-4 ring-accent/40"
              style={{ width: size * 1.1, height: size * 1.1 }}
            >
              {drag.target != null ? n(drag.target + 1) : ""}
            </span>
            <span
              translate="no"
              className="notranslate mt-1 block w-full truncate text-center text-[12px] font-bold leading-4"
            >
              {name(lifted.user)}
            </span>
          </div>
        ) : null}
      </div>

      {failed ? <Note tone="danger">{t("tryAgain")}</Note> : null}
    </div>
  );
}
