import { requireGroupAdmin } from "@/lib/auth";
import { listUsers, listEvents, listScenarios, listRules } from "@/lib/queries";
import { loadAiSettings } from "@/server/aiJudge";
import { AdminHome } from "@/components/screens/AdminHome";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await requireGroupAdmin();
  const groupId = user.activeGroupId!;
  const [users, events, scenarios, rules, ai] = await Promise.all([
    listUsers(groupId),
    listEvents(groupId),
    listScenarios(groupId),
    listRules(groupId),
    loadAiSettings(groupId),
  ]);
  return (
    <AdminHome
      events={events.length}
      users={users.length}
      scenarios={scenarios.length}
      rules={rules.length}
      aiModel={ai?.baseUrl && ai?.model ? ai.model : null}
    />
  );
}
