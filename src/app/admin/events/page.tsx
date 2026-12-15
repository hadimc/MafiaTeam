import { requireGroupAdmin } from "@/lib/auth";
import { listEvents } from "@/lib/queries";
import { AdminEvents } from "@/components/screens/AdminEvents";

export default async function Page() {
  const user = await requireGroupAdmin();
  const events = await listEvents(user.activeGroupId!);
  return <AdminEvents events={JSON.parse(JSON.stringify(events))} />;
}
