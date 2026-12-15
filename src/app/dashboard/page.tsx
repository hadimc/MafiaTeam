import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listEnabledMembers, listEvents, listFinishedGames } from "@/lib/queries";
import { computeStats } from "@/lib/stats";
import { DashboardView } from "@/components/screens/DashboardView";
import { GroupSwitcherBar } from "@/components/GroupSwitcherBar";
import { Button } from "@/components/ui";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await requireUser();

  if (!user.activeGroupId) {
    const dbUser = await prisma.user.findUnique({ where: { id: user.id } });
    return (
      <div className="flex flex-1 flex-col justify-center gap-4 py-8 text-center">
        <h1 className="text-2xl font-bold text-ink">هنوز گروهی نداری</h1>
        <p className="text-[15px] text-muted">Create a Group or wait for an admin invite</p>
        {dbUser?.emailVerifiedAt ? (
          <Link href="/groups/new">
            <Button size="lg">Create Group</Button>
          </Link>
        ) : (
          <p className="text-sm text-muted">Verify your email to create a Group.</p>
        )}
      </div>
    );
  }

  const groupId = user.activeGroupId;
  const [events, finished, members] = await Promise.all([
    listEvents(groupId),
    listFinishedGames(groupId),
    listEnabledMembers(groupId),
  ]);
  const stats = computeStats(finished, user.id, members);
  return (
    <>
      <GroupSwitcherBar user={user} label="گروه" />
      <DashboardView
        user={user}
        events={JSON.parse(JSON.stringify(events))}
        stats={JSON.parse(JSON.stringify(stats))}
      />
    </>
  );
}
