"use client";

import { useState } from "react";
import { useLang } from "@/lib/lang";
import { Button, Icon, SeatAvatar, fieldClass } from "@/components/ui";
import { addPlayerToEventAction } from "@/server/actions/events";

type Person = { displayName: string; displayNameEn: string };

export type ClubMember = {
  id: string;
  username: string;
  displayName: string;
  displayNameEn: string;
};

export function Roster({
  title,
  people,
  me,
  seat,
  canSwitch,
  onSwitch,
  onRemove,
}: {
  title: string;
  people: { userId: string; seatNumber?: number | null; user: Person }[];
  me: string;
  seat: "narrator" | "player";
  canSwitch: boolean;
  onSwitch: () => void;
  onRemove?: (userId: string) => void;
}) {
  const { t, name } = useLang();
  const [confirm, setConfirm] = useState<string | null>(null);
  const ordered =
    seat === "player"
      ? [...people].sort((a, b) => {
          const sa = a.seatNumber && a.seatNumber > 0 ? a.seatNumber : Number.MAX_SAFE_INTEGER;
          const sb = b.seatNumber && b.seatNumber > 0 ? b.seatNumber : Number.MAX_SAFE_INTEGER;
          return sa - sb;
        })
      : people;
  return (
    <div className="space-y-2">
      <p className="px-1 text-sm font-semibold text-muted">{title}</p>
      {ordered.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line px-4 py-3 text-[15px] text-muted">{t("nobodyYet")}</p>
      ) : (
        <ol className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-bg-elev">
          {ordered.map((reg, i) => (
            <li key={reg.userId} className="flex min-h-14 items-center gap-3 px-3 py-2">
              <SeatAvatar
                name={name(reg.user)}
                seat={seat === "player" ? (reg.seatNumber && reg.seatNumber > 0 ? reg.seatNumber : i + 1) : undefined}
                size="sm"
              />
              <span translate="no" className="notranslate min-w-0 flex-1 truncate font-medium">
                {name(reg.user)}
                {reg.userId === me ? <span className="text-sm text-muted"> ({t("you")})</span> : null}
              </span>
              {confirm === reg.userId && onRemove ? (
                <span className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirm(null);
                      onRemove(reg.userId);
                    }}
                    className="min-h-9 rounded-xl bg-danger/15 px-3 text-sm font-semibold text-danger"
                  >
                    {t("removeFromEvent")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirm(null)}
                    className="min-h-9 rounded-xl px-2 text-sm text-muted"
                  >
                    {t("cancel")}
                  </button>
                </span>
              ) : (
                <span className="flex shrink-0 items-center gap-1">
                  {reg.userId === me && canSwitch ? (
                    <button
                      type="button"
                      onClick={onSwitch}
                      className="min-h-9 rounded-xl border border-line bg-raised px-3 text-sm font-semibold"
                    >
                      {seat === "narrator" ? t("bePlayer") : t("beNarrator")}
                    </button>
                  ) : null}
                  {onRemove ? (
                    <button
                      type="button"
                      onClick={() => setConfirm(reg.userId)}
                      aria-label={t("removeFromEvent")}
                      className="flex h-9 w-9 items-center justify-center rounded-xl text-muted active:bg-raised"
                    >
                      <Icon name="trash" className="h-5 w-5" />
                    </button>
                  ) : null}
                </span>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export function AddPlayerForm({
  eventId,
  members,
  registeredIds,
}: {
  eventId: string;
  members: ClubMember[];
  registeredIds: string[];
}) {
  const { t, name } = useLang();
  const [userId, setUserId] = useState("");
  const taken = new Set(registeredIds);
  const available = members.filter((member) => !taken.has(member.id));
  const selected = available.some((member) => member.id === userId) ? userId : "";

  async function add() {
    if (!selected) return;
    await addPlayerToEventAction(eventId, selected);
    setUserId("");
  }

  if (available.length === 0) return <p className="px-1 text-sm text-muted">{t("everyoneHere")}</p>;
  return (
    <div className="flex gap-2">
      <select className={`${fieldClass} flex-1`} value={selected} onChange={(event) => setUserId(event.target.value)}>
        <option value="">{t("pickPlayer")}</option>
        {available.map((member) => (
          <option key={member.id} value={member.id}>
            {name(member)}
          </option>
        ))}
      </select>
      <Button onClick={() => void add()} disabled={!selected} className="w-auto shrink-0 px-4">
        <Icon name="plus" className="h-5 w-5" />
        {t("add")}
      </Button>
    </div>
  );
}

export function AvatarStack({ people }: { people: { userId: string; user: Person }[] }) {
  const { name } = useLang();
  const faces = people.slice(0, 5);
  return (
    <span className="flex">
      {faces.map((row, i) => (
        <span key={row.userId} className={i === 0 ? "" : "-ms-2.5"}>
          <SeatAvatar name={name(row.user)} size="sm" />
        </span>
      ))}
    </span>
  );
}
