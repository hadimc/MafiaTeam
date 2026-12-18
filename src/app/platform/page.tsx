import { requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Button } from "@/components/ui";
import { GroupIcon } from "@/components/GroupIcon";
import { PlatformNav } from "./PlatformNav";
import { GroupSuspendButton } from "./GroupSuspendButton";

export const dynamic = "force-dynamic";

function latestDate(dates: Array<Date | null | undefined>): Date | null {
  let best: Date | null = null;
  for (const d of dates) {
    if (!d) continue;
    if (!best || d.getTime() > best.getTime()) best = d;
  }
  return best;
}

function formatWhen(d: Date | null): string {
  if (!d) return "—";
  return d.toLocaleString("en-CA", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default async function PlatformPage() {
  await requireSuperAdmin();
  const groups = await prisma.group.findMany({
    orderBy: [{ enabled: "desc" }, { createdAt: "desc" }],
    include: {
      _count: { select: { memberships: true, events: true } },
      memberships: {
        where: { role: "admin" },
        orderBy: { createdAt: "asc" },
        include: {
          user: {
            select: {
              username: true,
              email: true,
              displayName: true,
              displayNameEn: true,
            },
          },
        },
      },
      events: {
        select: {
          createdAt: true,
          games: {
            select: {
              createdAt: true,
              startedAt: true,
              finishedAt: true,
            },
          },
        },
      },
    },
  });

  // Avoid Prisma groupBy(_max DateTime) on SQLite — it returns unparseable timestamps.
  const membershipDates = await prisma.groupMembership.findMany({
    select: { groupId: true, createdAt: true },
  });
  const lastMemberAt = new Map<string, Date>();
  for (const row of membershipDates) {
    const prev = lastMemberAt.get(row.groupId);
    if (!prev || row.createdAt.getTime() > prev.getTime()) {
      lastMemberAt.set(row.groupId, row.createdAt);
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-4 py-2">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink">Mafia Platform</h1>
          <p className="mt-1 text-[15px] text-muted">All Groups</p>
        </div>
        <Button href="/platform/groups/new" className="w-auto">
          New group
        </Button>
      </div>
      <PlatformNav current="groups" />
      <ul className="overflow-hidden rounded-2xl border border-line bg-panel">
        {groups.map((g) => {
          const games = g.events.flatMap((e) => e.games);
          const gameCount = games.length;
          const lastChange = latestDate([
            g.createdAt,
            lastMemberAt.get(g.id),
            ...g.events.map((e) => e.createdAt),
            ...games.flatMap((game) => [game.createdAt, game.startedAt, game.finishedAt]),
          ]);
          const admins = g.memberships.map((m) => m.user);

          return (
            <li key={g.id} className="border-b border-line px-4 py-4 last:border-b-0">
              <div className="flex items-start gap-3">
                <GroupIcon
                  groupId={g.id}
                  iconPath={g.iconPath}
                  name={g.nameEn || g.name}
                  size={48}
                  className="rounded-2xl"
                />
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-ink">
                    {g.nameEn || g.name}
                    {g.enabled ? null : (
                      <span className="ml-2 text-sm font-medium text-danger">suspended</span>
                    )}
                  </div>
                  {g.name ? <div className="text-sm text-muted">{g.name}</div> : null}
                </div>
                <GroupSuspendButton groupId={g.id} enabled={g.enabled} />
              </div>
              <div className="mt-2 space-y-1 text-sm text-muted" dir="ltr">
                <div>
                  <span className="text-ink/70">id</span> {g.slug}
                </div>
                <div>
                  {g._count.memberships} people · {gameCount} games · {g._count.events} events
                </div>
                <div>Last change {formatWhen(lastChange)}</div>
              </div>
              <div className="mt-3 space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Group admin{admins.length === 1 ? "" : "s"}
                </div>
                {admins.length === 0 ? (
                  <p className="text-sm text-muted">No admins</p>
                ) : (
                  <ul className="space-y-2">
                    {admins.map((admin) => {
                      const name =
                        admin.displayNameEn?.trim() ||
                        admin.displayName?.trim() ||
                        admin.username;
                      return (
                        <li key={admin.username} className="text-sm" dir="ltr">
                          <div className="font-medium text-ink">{name}</div>
                          <div className="text-muted">
                            @{admin.username}
                            {admin.email ? (
                              <>
                                {" · "}
                                <a
                                  className="text-accent underline-offset-2 hover:underline"
                                  href={`mailto:${admin.email}`}
                                >
                                  {admin.email}
                                </a>
                              </>
                            ) : null}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
              <div className="mt-3">
                <Button href={`/platform/groups/${g.id}/invite`} size="sm" variant="secondary" className="w-auto">
                  Invite
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
