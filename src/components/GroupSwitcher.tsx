"use client";

import { switchGroupAction } from "@/server/actions/groups";

export type GroupOption = { id: string; name: string; nameEn: string };

/** Only render when the user has 2+ Groups (caller should gate). */
export function GroupSwitcher({
  groups,
  activeGroupId,
  label,
}: {
  groups: GroupOption[];
  activeGroupId: string | null;
  label: string;
}) {
  if (groups.length < 2) return null;

  return (
    <label className="flex min-w-0 items-center gap-2 text-sm text-muted">
      <span className="shrink-0 font-semibold">{label}</span>
      <select
        className="min-w-0 flex-1 rounded-xl border border-line bg-panel px-3 py-1.5 text-ink"
        value={activeGroupId ?? ""}
        onChange={(e) => {
          const id = e.target.value;
          if (id) void switchGroupAction(id);
        }}
      >
        {groups.map((g) => (
          <option key={g.id} value={g.id}>
            {g.nameEn?.trim() || g.name.trim() || "Group"}
          </option>
        ))}
      </select>
    </label>
  );
}
