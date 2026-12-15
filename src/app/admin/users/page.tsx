import { requireGroupAdmin } from "@/lib/auth";
import { listUsers } from "@/lib/queries";
import { AdminUsers } from "@/components/screens/AdminUsers";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const user = await requireGroupAdmin();
  const users = await listUsers(user.activeGroupId!);
  return (
    <AdminUsers
      users={users.map((u) => ({
        id: u.id,
        username: u.username,
        displayName: u.displayName,
        displayNameEn: u.displayNameEn,
        email: u.email,
        enabled: u.enabled,
        isAdmin: u.memberships[0]?.role === "admin",
        hasPassword: Boolean(u.passwordHash),
      }))}
    />
  );
}
