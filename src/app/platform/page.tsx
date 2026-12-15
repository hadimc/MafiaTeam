import { requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function PlatformPage() {
  await requireSuperAdmin();
  const groups = await prisma.group.findMany({
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { memberships: true, events: true } } },
  });

  return (
    <div className="flex flex-1 flex-col gap-4 py-2">
      <div>
        <h1 className="text-2xl font-bold text-ink">Mafia Platform</h1>
        <p className="mt-1 text-[15px] text-muted">All Groups</p>
      </div>
      <ul className="overflow-hidden rounded-2xl border border-line bg-panel">
        {groups.map((g) => (
          <li key={g.id} className="border-b border-line px-4 py-3 last:border-b-0">
            <div className="font-semibold text-ink">{g.nameEn || g.name}</div>
            <div className="text-sm text-muted" dir="ltr">
              {g.slug} · {g._count.memberships} members · {g._count.events} events
            </div>
            <div className="text-sm text-muted">{g.name}</div>
          </li>
        ))}
      </ul>
    </div>
  );
}
