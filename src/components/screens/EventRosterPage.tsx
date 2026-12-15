"use client";

import { useLang } from "@/lib/lang";
import { PageHeader } from "@/components/ui";
import { AddPlayerForm, Roster, type ClubMember } from "@/components/screens/Roster";
import { MAX_NARRATORS, splitRoster } from "@/lib/roster";
import { isRosterOpen } from "@/lib/stats";
import { removePlayerFromEventAction } from "@/server/actions/events";
import type { SessionUser } from "@/lib/auth";

type Person = { displayName: string; displayNameEn: string };

export function EventRosterPage({
  user,
  event,
  members = [],
}: {
  user: SessionUser;
  event: {
    id: string;
    slug: string;
    title: string;
    titleEn: string;
    status: string;
    narrators: { userId: string; user: { id: string } & Person }[];
    registrations: { userId: string; user: Person }[];
  };
  members?: ClubMember[];
}) {
  const { t, n, pick } = useLang();
  const { narrators, players } = splitRoster(event.registrations, event);
  const canEdit = user.isGroupAdmin && isRosterOpen(event.status);
  const onRemove = canEdit ? (userId: string) => void removePlayerFromEventAction(event.id, userId) : undefined;
  return (
    <div className="flex flex-1 flex-col gap-5">
      <PageHeader title={t("playerList")} sub={pick(event.title, event.titleEn)} backHref={`/events/${event.slug}`} />
      <Roster
        title={`${t("narrators")} · ${n(narrators.length)}/${n(MAX_NARRATORS)}`}
        people={narrators}
        me={user.id}
        seat="narrator"
        canSwitch={false}
        onSwitch={() => undefined}
        onRemove={onRemove}
      />
      <Roster
        title={`${t("players")} · ${n(players.length)}`}
        people={players}
        me={user.id}
        seat="player"
        canSwitch={false}
        onSwitch={() => undefined}
        onRemove={onRemove}
      />
      {canEdit ? (
        <AddPlayerForm eventId={event.id} members={members} registeredIds={event.registrations.map((row) => row.userId)} />
      ) : null}
    </div>
  );
}
