import { requireActiveGroup } from "@/lib/auth";
import { getEventBySlug, listEnabledMembers } from "@/lib/queries";
import { notFound } from "next/navigation";
import { EventRosterPage } from "@/components/screens/EventRosterPage";

export const dynamic = "force-dynamic";

export default async function EventPlayersPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { user, groupId } = await requireActiveGroup();
  const event = await getEventBySlug(groupId, slug);
  if (!event) notFound();
  const members = user.isGroupAdmin ? await listEnabledMembers(groupId) : [];
  return (
    <EventRosterPage
      user={user}
      event={JSON.parse(JSON.stringify(event))}
      members={JSON.parse(JSON.stringify(members))}
    />
  );
}
