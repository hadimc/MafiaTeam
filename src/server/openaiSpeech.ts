import { detectAssistantLang } from "@/lib/assistantKnowledge";
import { speechFilename } from "@/lib/speechFile";

export type SpeechEndpoint = { baseUrl: string; model: string; apiKey: string };
export type SpeechClip = { audio: Uint8Array; contentType: string };

export function envSpeechConfig() {
  return {
    apiKey: process.env.OPENAI_API_KEY?.trim() ?? "",
    transcribeModel: process.env.OPENAI_TRANSCRIBE_MODEL?.trim() || "gpt-4o-mini-transcribe",
    ttsModel: process.env.OPENAI_TTS_MODEL?.trim() || "gpt-4o-mini-tts",
    voice: process.env.OPENAI_TTS_VOICE?.trim() || "marin",
  };
}

/** @deprecated Use envSpeechConfig. Kept for existing tests. */
export function speechConfig() {
  return envSpeechConfig();
}

export function speechVoice() {
  return envSpeechConfig().voice;
}

function apiRoot(baseUrl: string) {
  return baseUrl.replace(/\/+$/, "");
}

function liveModel(model: string) {
  return /^gpt-live-/i.test(model);
}

function audioChatModel(model: string) {
  return /^gpt-audio-/i.test(model);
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

function pcmToWav(pcm: Uint8Array, rate = 24000) {
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return new Uint8Array(Buffer.concat([header, Buffer.from(pcm)]));
}

function pcmRms(pcm: Uint8Array) {
  if (pcm.length < 2) return 0;
  const view = Buffer.from(pcm);
  let sum = 0;
  const n = Math.floor(view.length / 2);
  for (let i = 0; i < n; i += 1) {
    const sample = view.readInt16LE(i * 2);
    sum += sample * sample;
  }
  return Math.sqrt(sum / Math.max(n, 1));
}

export async function transcribeAudio(file: Blob, config: SpeechEndpoint, fetchImpl: typeof fetch = fetch) {
  if (!config.baseUrl || !config.model) throw new Error("Speech-to-text is not configured");
  const body = new FormData();
  body.append("file", file, speechFilename(file.type));
  body.append("model", config.model);
  const response = await fetchImpl(`${apiRoot(config.baseUrl)}/audio/transcriptions`, {
    method: "POST",
    headers: config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : undefined,
    body,
    cache: "no-store",
  });
  const text = await response.text();
  if (!response.ok) throw new Error(errorDetail(response.status, text));
  const data = JSON.parse(text) as { text?: string };
  return (data.text ?? "").trim();
}

async function synthesizeRestSpeech(text: string, config: SpeechEndpoint, fetchImpl: typeof fetch) {
  const response = await fetchImpl(`${apiRoot(config.baseUrl)}/audio/speech`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
    },
    body: JSON.stringify({
      model: config.model,
      voice: speechVoice(),
      input: text,
      instructions: speechInstructions(text),
      response_format: "mp3",
    }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(errorDetail(response.status, await response.text()));
  return { audio: new Uint8Array(await response.arrayBuffer()), contentType: "audio/mpeg" } satisfies SpeechClip;
}

async function synthesizeAudioChat(text: string, config: SpeechEndpoint, fetchImpl: typeof fetch) {
  const response = await fetchImpl(`${apiRoot(config.baseUrl)}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
    },
    body: JSON.stringify({
      model: config.model,
      modalities: ["text", "audio"],
      audio: { voice: speechVoice(), format: "pcm16" },
      stream: true,
      messages: [
        { role: "system", content: speechInstructions(text) },
        { role: "user", content: `Read this aloud exactly, in full, then stop: ${text}` },
      ],
    }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(errorDetail(response.status, await response.text()));
  if (!response.body) throw new Error("TTS stream was empty");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  const chunks: Buffer[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const data = trimmed.slice(5).trim();
      if (!data || data === "[DONE]") continue;
      let chunk: { choices?: { delta?: { audio?: { data?: string } } }[] };
      try {
        chunk = JSON.parse(data) as typeof chunk;
      } catch {
        continue;
      }
      const audio = chunk.choices?.[0]?.delta?.audio?.data;
      if (audio) chunks.push(Buffer.from(audio, "base64"));
    }
  }
  const pcm = Buffer.concat(chunks);
  if (!pcm.length) throw new Error("TTS returned no audio");
  return { audio: pcmToWav(pcm), contentType: "audio/wav" } satisfies SpeechClip;
}

function connectSocket(url: string, token: string) {
  return new Promise<WebSocket>((resolve, reject) => {
    const socket = new WebSocket(url, { headers: { Authorization: `Bearer ${token}` } } as never);
    const timer = setTimeout(() => reject(new Error("Live speech connection timed out")), 10_000);
    socket.addEventListener("open", () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.addEventListener("error", () => {
      clearTimeout(timer);
      reject(new Error("Live speech connection failed"));
    });
  });
}

async function synthesizeLiveSpeech(text: string, config: SpeechEndpoint, fetchImpl: typeof fetch) {
  const secretResponse = await fetchImpl(`${apiRoot(config.baseUrl)}/live/client_secrets`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
    },
    body: JSON.stringify({ session: { model: config.model } }),
    cache: "no-store",
  });
  const secretText = await secretResponse.text();
  if (!secretResponse.ok) throw new Error(errorDetail(secretResponse.status, secretText));
  const secret = JSON.parse(secretText) as { value?: string; websocket_url?: string };
  if (!secret.value || !secret.websocket_url) throw new Error("Live speech did not return a session secret");

  const socket = await connectSocket(secret.websocket_url, secret.value);
  const chunks: Buffer[] = [];
  let transcript = "";
  let lastLoudAt = 0;
  const silence = Buffer.alloc(4800).toString("base64");
  const pump = setInterval(() => {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: "session.input_audio.append", audio: silence }));
    }
  }, 100);

  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Live speech timed out")), 25_000);
      const idle = setInterval(() => {
        if (chunks.length && lastLoudAt && Date.now() - lastLoudAt > 700 && transcript.trim()) {
          clearInterval(idle);
          clearTimeout(timeout);
          resolve();
        }
      }, 100);
      socket.addEventListener("message", (event) => {
        const payload = JSON.parse(String(event.data)) as {
          type?: string;
          delta?: string;
          error?: { message?: string };
        };
        if (payload.type === "session.output_transcript.delta" && payload.delta) transcript += payload.delta;
        if (payload.type === "session.output_audio.delta" && payload.delta) {
          const pcm = Buffer.from(payload.delta, "base64");
          chunks.push(pcm);
          if (pcmRms(pcm) > 300) lastLoudAt = Date.now();
        }
        if (payload.type === "error") {
          clearInterval(idle);
          clearTimeout(timeout);
          reject(new Error(payload.error?.message || "Live speech failed"));
        }
        if (payload.type === "session.closed") {
          clearInterval(idle);
          clearTimeout(timeout);
          resolve();
        }
      });
      socket.addEventListener("close", () => {
        clearInterval(idle);
        clearTimeout(timeout);
        resolve();
      });
      socket.send(
        JSON.stringify({
          type: "session.start",
          session: {
            model: config.model,
            instructions: speechInstructions(text),
            audio: { format: { type: "audio/pcm", rate: 24000 }, output: { voice: speechVoice() } },
            input: [
              {
                role: "developer",
                content: [{ type: "input_text", text: `Read this aloud exactly, in full, then stop: ${text}` }],
              },
            ],
          },
        }),
      );
    });
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: "session.close" }));
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 1500);
        socket.addEventListener("message", (event) => {
          try {
            if ((JSON.parse(String(event.data)) as { type?: string }).type === "session.closed") {
              clearTimeout(timer);
              resolve();
            }
          } catch {
            // ignore
          }
        });
      });
    }
  } finally {
    clearInterval(pump);
    try {
      socket.close();
    } catch {
      // already closed
    }
  }

  const pcm = Buffer.concat(chunks);
  if (!pcm.length) throw new Error("Live speech returned no audio");
  return { audio: pcmToWav(pcm), contentType: "audio/wav" } satisfies SpeechClip;
}

export async function synthesizeSpeech(input: string, config: SpeechEndpoint, fetchImpl: typeof fetch = fetch) {
  if (!config.baseUrl || !config.model) throw new Error("Text-to-speech is not configured");
  const text = cleanForSpeech(input).slice(0, 4000);
  if (!text) throw new Error("empty");
  if (liveModel(config.model)) return synthesizeLiveSpeech(text, config, fetchImpl);
  if (audioChatModel(config.model)) return synthesizeAudioChat(text, config, fetchImpl);
  return synthesizeRestSpeech(text, config, fetchImpl);
}
