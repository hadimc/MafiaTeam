import { requireActiveGroup } from "@/lib/auth";
import { loadAiConfig } from "@/server/aiJudge";
import { AssistantView } from "@/components/screens/AssistantView";

export default async function Page() {
  const { groupId } = await requireActiveGroup();
  const config = await loadAiConfig(groupId);
  return <AssistantView configured={Boolean(config)} />;
}
