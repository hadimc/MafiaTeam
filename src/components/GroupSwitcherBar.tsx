import { prisma } from "@/lib/db";
import type { SessionUser } from "@/lib/auth";
import { GroupSwitcher } from "@/components/GroupSwitcher";

/** Server wrapper: loads memberships and shows switcher only for 2+ Groups. */
export async function GroupSwitcherBar({
  user,
  label,
}: {
  user: SessionUser;
  label: string;
}) {
  const memberships = await prisma.groupMembership.findMany({
    where: { userId: user.id },
    include: { group: { select: { id: true, name: true, nameEn: true } } },
    orderBy: { createdAt: "asc" },
  });
  if (memberships.length < 2) return null;
  return (
    <div className="mb-3 px-1">
      <GroupSwitcher
        label={label}
        activeGroupId={user.activeGroupId}
        groups={memberships.map((m) => m.group)}
      />
    </div>
  );
}
