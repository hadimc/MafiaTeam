import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Note } from "@/components/ui";
import { PlatformNav } from "../../../PlatformNav";
import { InviteToGroupForm } from "./InviteToGroupForm";

export const dynamic = "force-dynamic";

export default async function PlatformInvitePage({ params }: { params: Promise<{ id: string }> }) {
  await requireSuperAdmin();
  const { id } = await params;
  const group = await prisma.group.findUnique({
    where: { id },
    select: { id: true, name: true, nameEn: true, slug: true, enabled: true },
  });
  if (!group) notFound();

  const title = group.nameEn.trim() || group.name.trim() || group.slug;

  return (
    <div className="flex flex-1 flex-col gap-4 py-2">
      <div>
        <p className="text-sm">
          <Link href="/platform" className="font-semibold text-accent">
            ← Groups
          </Link>
        </p>
        <h1 className="mt-2 text-2xl font-bold text-ink">Invite to {title}</h1>
        <p className="mt-1 text-[15px] text-muted">
          A new email gets an invite link. An existing account is added to this group.
        </p>
      </div>
      <PlatformNav current="groups" />
      {group.enabled ? null : (
        <Note tone="warn">This group is suspended. Invited people cannot open it until you unsuspend it.</Note>
      )}
      <InviteToGroupForm groupId={group.id} />
    </div>
  );
}
