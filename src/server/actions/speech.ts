"use server";

import { getSessionUser } from "@/lib/auth";
import { errorMessage } from "@/server/aiJudge";
import { transcribeAudio, type SpeechLang } from "@/server/openaiSpeech";

const MAX_AUDIO_BYTES = 2_500_000;

export async function transcribeAssistantAudio(
  formData: FormData,
): Promise<{ ok: true; text: string } | { ok: false; error: "signedOut" | "empty" | "tooLong" | string }> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "signedOut" };

  const audio = formData.get("audio");
  if (!(audio instanceof File) || audio.size <= 0) return { ok: false, error: "empty" };
  if (audio.size > MAX_AUDIO_BYTES) return { ok: false, error: "tooLong" };

  const lang: SpeechLang = formData.get("lang") === "fa" ? "fa" : "en";
  try {
    const text = await transcribeAudio(audio, lang);
    if (!text) return { ok: false, error: "empty" };
    return { ok: true, text };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}
