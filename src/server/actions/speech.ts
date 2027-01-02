"use server";

import { getSessionUser } from "@/lib/auth";
import { errorMessage, loadSpeechConfig } from "@/server/aiJudge";
import { transcribeAudio } from "@/server/openaiSpeech";

const MAX_AUDIO_BYTES = 2_500_000;

export async function transcribeAssistantAudio(
  formData: FormData,
): Promise<{ ok: true; text: string } | { ok: false; error: "signedOut" | "empty" | "tooLong" | string }> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "signedOut" };
  if (!user.activeGroupId) return { ok: false, error: "signedOut" };

  const audio = formData.get("audio");
  if (!(audio instanceof File) || audio.size <= 0) return { ok: false, error: "empty" };
  if (audio.size > MAX_AUDIO_BYTES) return { ok: false, error: "tooLong" };

  try {
    const speech = await loadSpeechConfig(user.activeGroupId);
    if (!speech.stt) return { ok: false, error: "Speech-to-text is not configured" };
    const text = await transcribeAudio(audio, speech.stt);
    if (!text) return { ok: false, error: "empty" };
    return { ok: true, text };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}
