import { requireGroupAdmin } from "@/lib/auth";
import { loadAiSettings } from "@/server/aiJudge";
import { AdminAi } from "@/components/screens/AdminAi";

export default async function Page() {
  const user = await requireGroupAdmin();
  const settings = await loadAiSettings(user.activeGroupId!);
  return (
    <AdminAi
      settings={{
        text: {
          baseUrl: settings?.baseUrl ?? "",
          model: settings?.model ?? "",
          hasKey: Boolean(settings?.apiKey),
        },
        stt: {
          baseUrl: settings?.sttBaseUrl ?? "",
          model: settings?.sttModel ?? "",
          hasKey: Boolean(settings?.sttApiKey),
        },
        tts: {
          baseUrl: settings?.ttsBaseUrl ?? "",
          model: settings?.ttsModel ?? "",
          hasKey: Boolean(settings?.ttsApiKey),
        },
      }}
    />
  );
}
