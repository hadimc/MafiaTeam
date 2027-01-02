import { requireActiveGroup } from "@/lib/auth";
import { loadAiConfig, loadSpeechConfig } from "@/server/aiJudge";
import { AssistantView } from "@/components/screens/AssistantView";

export default async function Page() {
  const { groupId } = await requireActiveGroup();
  const [config, speech] = await Promise.all([loadAiConfig(groupId), loadSpeechConfig(groupId)]);
  return <AssistantView configured={Boolean(config)} speech={Boolean(speech.stt && speech.tts)} />;
}
