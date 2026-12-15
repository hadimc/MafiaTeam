import { requireGroupAdmin } from "@/lib/auth";
import { listAllScenarios } from "@/lib/queries";
import { AdminScenarios } from "@/components/screens/AdminScenarios";

export default async function Page() {
  const user = await requireGroupAdmin();
  const scenarios = await listAllScenarios(user.activeGroupId!);
  return (
    <AdminScenarios
      scenarios={scenarios.map((scenario) => ({
        id: scenario.id,
        name: scenario.name,
        nameEn: scenario.nameEn,
        attendeeCount: scenario.attendeeCount,
        narratorCount: scenario.narratorCount,
        supportedPlayerCount: scenario.supportedPlayerCount,
        eventCount: scenario._count.events,
        roles: scenario.roles.map((role) => ({
          name: role.name,
          nameEn: role.nameEn,
          quantity: role.quantity,
        })),
      }))}
    />
  );
}
