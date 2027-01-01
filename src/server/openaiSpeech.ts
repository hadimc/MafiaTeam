import { detectAssistantLang } from "@/lib/assistantKnowledge";
import { speechFilename } from "@/lib/speechFile";

const API = "https://api.openai.com/v1";

export function speechConfig() {
  return {
    apiKey: process.env.OPENAI_API_KEY?.trim() ?? "",
    transcribeModel: process.env.OPENAI_TRANSCRIBE_MODEL?.trim() || "gpt-4o-mini-transcribe",
    ttsModel: process.env.OPENAI_TTS_MODEL?.trim() || "gpt-4o-mini-tts",
    voice: process.env.OPENAI_TTS_VOICE?.trim() || "marin",
  };
}

export function openAiSpeechConfigured() {
  return Boolean(speechConfig().apiKey);
}

/** Voice direction for the TTS model. Farsi is steered to a Tehran accent. */
export function speechInstructions(text: string) {
  if (detectAssistantLang(text) === "fa") {
    return [
      "Speak Iranian Persian (Farsi) with a natural Tehran accent, as a native speaker from Tehran.",
      "Keep that Tehran accent for the whole reply. Do not switch into Dari, Arabic, or an English-foreign accent.",
      "Pronounce every Persian word clearly and completely, including ezafe between words.",
      "Read numbers in Persian.",
      "Read the input exactly as written. Do not translate, summarize, or add words.",
    ].join(" ");
  }
  return "Read the input exactly as written, in English. Do not translate, summarize, or add words.";
}

/** Strip markdown that a speaker would spell or stumble over. */
export function cleanForSpeech(text: string) {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/#{1,6}\s*/g, "")
    .replace(/^\s*[-•*]\s+/gm, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[|#>_~]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function errorDetail(status: number, text: string) {
  let detail = text;
  try {
    const body = JSON.parse(text) as { error?: { message?: string } | string; message?: string };
    detail = (typeof body.error === "string" ? body.error : body.error?.message) ?? body.message ?? text;
  } catch {
    // keep the raw body
  }
  const line = detail.replace(/\s+/g, " ").trim();
  return `HTTP ${status}: ${line.slice(0, 240) || "request failed"}`;
}

export async function transcribeAudio(file: Blob, fetchImpl: typeof fetch = fetch) {
  const cfg = speechConfig();
  if (!cfg.apiKey) throw new Error("OPENAI_API_KEY is not set");
  const body = new FormData();
  const filename = speechFilename(file.type);
  body.append("file", file, filename);
  body.append("model", cfg.transcribeModel);
  const response = await fetchImpl(`${API}/audio/transcriptions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.apiKey}` },
    body,
    cache: "no-store",
  });
  const text = await response.text();
  if (!response.ok) throw new Error(errorDetail(response.status, text));
  const data = JSON.parse(text) as { text?: string };
  return (data.text ?? "").trim();
}

export async function synthesizeSpeech(input: string, fetchImpl: typeof fetch = fetch) {
  const cfg = speechConfig();
  if (!cfg.apiKey) throw new Error("OPENAI_API_KEY is not set");
  const text = cleanForSpeech(input).slice(0, 4000);
  if (!text) throw new Error("empty");
  const response = await fetchImpl(`${API}/audio/speech`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: cfg.ttsModel,
      voice: cfg.voice,
      input: text,
      instructions: speechInstructions(text),
      response_format: "mp3",
    }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(errorDetail(response.status, await response.text()));
  return new Uint8Array(await response.arrayBuffer());
}
