import { requireUser } from "@/lib/auth";
import { loadAiConfig } from "@/server/aiJudge";
import { AssistantView } from "@/components/screens/AssistantView";

export default async function Page() {
  await requireUser("/assistant");
  const config = await loadAiConfig();
  return <AssistantView configured={Boolean(config)} />;
}
