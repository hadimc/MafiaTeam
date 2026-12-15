export type MembershipRef = { groupId: string; role?: string };

/** Pure helper: pick which Group is active given memberships + optional preference. */
export function pickActiveGroupId(
  memberships: MembershipRef[],
  preferred: string | null | undefined,
): string | null {
  if (!memberships.length) return null;
  if (memberships.length === 1) return memberships[0].groupId;
  if (preferred && memberships.some((m) => m.groupId === preferred)) return preferred;
  return memberships[0].groupId;
}

export function assertSameGroup(resourceGroupId: string, activeGroupId: string): boolean {
  return resourceGroupId === activeGroupId;
}

export function slugifyGroupName(nameEn: string): string {
  const base = nameEn
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return base || "group";
}
