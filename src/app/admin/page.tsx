import { requireAdmin } from "@/lib/auth";
import { listEvents, listRules, listScenarios, listUsers } from "@/lib/queries";
import { loadAiSettings } from "@/server/aiJudge";
import { AdminHome } from "@/components/screens/AdminHome";

export default async function Page() {
  await requireAdmin();
  const [users, events, scenarios, rules, ai] = await Promise.all([
    listUsers(),
    listEvents(),
    listScenarios(),
    listRules(),
    loadAiSettings(),
  ]);
  return (
    <AdminHome
      users={users.length}
      events={events.length}
      scenarios={scenarios.length}
      rules={rules.length}
      aiModel={ai?.baseUrl && ai.model ? ai.model : null}
    />
  );
}
