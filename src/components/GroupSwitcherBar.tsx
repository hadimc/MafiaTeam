import { prisma } from "@/lib/db";
import type { SessionUser } from "@/lib/auth";
import type { Lang } from "@/lib/i18n";
import { GroupIcon } from "@/components/GroupIcon";
import { GroupSwitcher } from "@/components/GroupSwitcher";

/** Shows the active Group after sign-in. Switcher only when the user has 2+ Groups. */
export async function GroupSwitcherBar({
  user,
  label,
  lang,
}: {
  user: SessionUser;
  label: string;
  lang: Lang;
}) {
  if (!user.activeGroupId) return null;

  const memberships = await prisma.groupMembership.findMany({
    where: { userId: user.id },
    include: { group: { select: { id: true, name: true, nameEn: true, iconPath: true } } },
    orderBy: { createdAt: "asc" },
  });
  if (!memberships.length) return null;

  const groups = memberships.map((m) => m.group);
  const active = groups.find((g) => g.id === user.activeGroupId) ?? groups[0];
  // Always show the human Group name — never the internal id.
  const title =
    (lang === "fa"
      ? active.name.trim() || active.nameEn.trim()
      : active.nameEn.trim() || active.name.trim()) || "Group";

  if (groups.length >= 2) {
    return (
      <div className="mb-3 border-b border-line pb-3">
        <div className="flex items-center gap-2">
          <GroupIcon groupId={active.id} iconPath={active.iconPath} name={title} size={32} />
          <div className="min-w-0 flex-1">
            <GroupSwitcher label={label} activeGroupId={user.activeGroupId} groups={groups} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mb-3 flex items-center justify-between gap-3 border-b border-line pb-3 px-1">
      <span className="shrink-0 text-sm font-semibold text-muted">{label}</span>
      <div className="flex min-w-0 items-center gap-2">
        <GroupIcon groupId={active.id} iconPath={active.iconPath} name={title} size={28} />
        <span className="min-w-0 truncate text-end text-[15px] font-semibold text-ink">{title}</span>
      </div>
    </div>
  );
}
