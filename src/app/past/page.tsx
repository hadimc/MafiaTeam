import { requireActiveGroup } from "@/lib/auth";
import { listEvents } from "@/lib/queries";
import { PastEventsView } from "@/components/screens/DashboardView";

export const dynamic = "force-dynamic";

export default async function PastEventsPage() {
  const { groupId } = await requireActiveGroup();
  const events = await listEvents(groupId);
  return <PastEventsView events={JSON.parse(JSON.stringify(events))} />;
}
