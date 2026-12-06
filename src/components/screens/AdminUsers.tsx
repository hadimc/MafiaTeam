"use client";

import { useLang } from "@/lib/lang";
import { Button, Icon, ListGroup, ListRow, SeatAvatar, StatusPill } from "@/components/ui";

type UserRow = {
  id: string;
  username: string;
  email: string;
  displayName: string;
  displayNameEn: string;
  isAdmin: boolean;
  enabled: boolean;
  hasPassword: boolean;
};

export function AdminUsers({ users }: { users: UserRow[] }) {
  const { lang, t, name } = useLang();
  const sorted = [...users].sort((a, b) => name(a).localeCompare(name(b), lang));

  return (
    <div className="flex flex-1 flex-col gap-4">
      <Button href="/admin/users/new">
        <Icon name="plus" className="h-5 w-5" />
        {t("inviteUser")}
      </Button>
      <ListGroup>
        {sorted.map((user) => {
          const status = !user.enabled ? t("disabled") : user.hasPassword ? t("enabled") : t("pendingInvite");
          return (
            <ListRow
              key={user.id}
              href={`/admin/users/${user.id}`}
              label={
                <span className="flex items-center gap-2">
                  <SeatAvatar name={name(user)} size="sm" />
                  <span className="min-w-0 truncate">
                    {name(user)}
                    {user.isAdmin ? <span className="text-sm text-accent"> · {t("admin")}</span> : null}
                  </span>
                </span>
              }
              hint={<span dir="ltr">{user.email}</span>}
              trailing={
                <StatusPill tone={!user.enabled ? "muted" : user.hasPassword ? "live" : "accent"}>{status}</StatusPill>
              }
            />
          );
        })}
      </ListGroup>
    </div>
  );
}
