import Link from "next/link";
import { requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Button } from "@/components/ui";
import { PlatformNav } from "../PlatformNav";
import { SuspendButton } from "./SuspendButton";

export const dynamic = "force-dynamic";

export default async function PlatformUsersPage() {
  const me = await requireSuperAdmin();
  const users = await prisma.user.findMany({
    orderBy: [{ enabled: "desc" }, { createdAt: "desc" }],
    include: {
      memberships: {
        include: { group: { select: { nameEn: true, name: true, slug: true } } },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  return (
    <div className="flex flex-1 flex-col gap-4 py-2">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink">Mafia Platform</h1>
          <p className="mt-1 text-[15px] text-muted">Accounts</p>
        </div>
        <Button href="/platform/users/new" className="w-auto">
          Create account
        </Button>
      </div>
      <PlatformNav current="accounts" />
      <ul className="overflow-hidden rounded-2xl border border-line bg-panel">
        {users.map((user) => {
          const name =
            user.displayNameEn?.trim() || user.displayName?.trim() || user.username;
          const groups = user.memberships
            .map((m) => `${m.group.nameEn || m.group.name} (${m.role})`)
            .join(" · ");
          return (
            <li
              key={user.id}
              className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-4 last:border-b-0"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="font-semibold text-ink">
                  {name}
                  {!user.enabled ? (
                    <span className="ml-2 text-sm font-medium text-danger">suspended</span>
                  ) : null}
                  {user.isSuperAdmin ? (
                    <span className="ml-2 text-sm font-medium text-accent">super-admin</span>
                  ) : null}
                </div>
                <div className="text-sm text-muted" dir="ltr">
                  @{user.username}
                  {user.email ? (
                    <>
                      {" · "}
                      <a
                        className="text-accent underline-offset-2 hover:underline"
                        href={`mailto:${user.email}`}
                      >
                        {user.email}
                      </a>
                    </>
                  ) : null}
                </div>
                <div className="text-sm text-muted">
                  {groups || "No Group"}
                  {!user.passwordHash ? " · invite pending" : null}
                </div>
              </div>
              <SuspendButton
                userId={user.id}
                enabled={user.enabled}
                disabled={user.id === me.id}
              />
            </li>
          );
        })}
      </ul>
      {users.length === 0 ? (
        <p className="text-center text-sm text-muted">
          No accounts yet.{" "}
          <Link href="/platform/users/new" className="font-semibold text-accent">
            Create one
          </Link>
        </p>
      ) : null}
    </div>
  );
}
