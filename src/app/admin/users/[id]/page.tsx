import { notFound } from "next/navigation";
import { requireGroupAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { UserEditor } from "@/components/screens/UserEditor";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireGroupAdmin();
  const groupId = admin.activeGroupId!;
  const { id } = await params;
  const membership = await prisma.groupMembership.findUnique({
    where: { userId_groupId: { userId: id, groupId } },
    include: { user: true },
  });
  if (!membership) notFound();
  const user = membership.user;
  return (
    <UserEditor
      user={{
        id: user.id,
        username: user.username,
        email: user.email,
        displayName: user.displayName,
        displayNameEn: user.displayNameEn,
        isAdmin: membership.role === "admin",
        enabled: user.enabled,
        hasPassword: Boolean(user.passwordHash),
      }}
    />
  );
}
