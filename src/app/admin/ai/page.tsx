import { requireAdmin } from "@/lib/auth";
import { loadAiSettings } from "@/server/aiJudge";
import { AdminAi } from "@/components/screens/AdminAi";

export default async function Page() {
  await requireAdmin();
  const settings = await loadAiSettings();
  return (
    <AdminAi
      settings={{
        baseUrl: settings?.baseUrl ?? "",
        model: settings?.model ?? "",
        hasKey: Boolean(settings?.apiKey),
      }}
    />
  );
}
