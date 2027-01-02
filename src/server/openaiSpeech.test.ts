import assert from "node:assert/strict";
import test from "node:test";
import { cleanForSpeech, speechConfig, speechInstructions, synthesizeSpeech, transcribeAudio } from "./openaiSpeech";

const openai = { baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini-tts", apiKey: "test-key" };

test("cleanForSpeech drops markdown markers", () => {
  assert.equal(cleanForSpeech("**Godfather** has one shield.\n- Second line"), "Godfather has one shield. Second line");
});

test("speechConfig falls back to transcription and speech models", () => {
  const prev = {
    key: process.env.OPENAI_API_KEY,
    transcribe: process.env.OPENAI_TRANSCRIBE_MODEL,
    tts: process.env.OPENAI_TTS_MODEL,
    voice: process.env.OPENAI_TTS_VOICE,
  };
  process.env.OPENAI_API_KEY = "test-key";
  delete process.env.OPENAI_TRANSCRIBE_MODEL;
  delete process.env.OPENAI_TTS_MODEL;
  delete process.env.OPENAI_TTS_VOICE;
  const cfg = speechConfig();
  assert.equal(cfg.transcribeModel, "gpt-4o-mini-transcribe");
  assert.equal(cfg.ttsModel, "gpt-4o-mini-tts");
  assert.equal(cfg.voice, "marin");
  process.env.OPENAI_API_KEY = prev.key;
  if (prev.transcribe === undefined) delete process.env.OPENAI_TRANSCRIBE_MODEL;
  else process.env.OPENAI_TRANSCRIBE_MODEL = prev.transcribe;
  if (prev.tts === undefined) delete process.env.OPENAI_TTS_MODEL;
  else process.env.OPENAI_TTS_MODEL = prev.tts;
  if (prev.voice === undefined) delete process.env.OPENAI_TTS_VOICE;
  else process.env.OPENAI_TTS_VOICE = prev.voice;
});

test("transcribeAudio posts the clip to the configured endpoint", async () => {
  const seen = { url: "", model: "", language: "", auth: "" };
  const fetchImpl: typeof fetch = async (input, init) => {
    const body = init?.body as FormData;
    seen.url = String(input);
    seen.model = String(body.get("model"));
    seen.language = String(body.get("language"));
    seen.auth = String((init?.headers as Record<string, string>).Authorization);
    return new Response(JSON.stringify({ text: "چهار مافیا" }), { status: 200 });
  };
  const text = await transcribeAudio(
    new Blob(["abc"], { type: "audio/webm" }),
    { baseUrl: "https://api.corvic.ai/openai/v1", model: "gpt-transcribe", apiKey: "corvic-key" },
    fetchImpl,
  );
  assert.equal(text, "چهار مافیا");
  assert.equal(seen.url, "https://api.corvic.ai/openai/v1/audio/transcriptions");
  assert.equal(seen.model, "gpt-transcribe");
  assert.equal(seen.language, "null");
  assert.equal(seen.auth, "Bearer corvic-key");
});

test("Farsi speech instructions ask for a Tehran accent and exact wording", () => {
  const instructions = speechInstructions("نقش مافیا در شب بیدار می‌شود.");
  assert.match(instructions, /Tehran/i);
  assert.match(instructions, /Iranian Persian|Farsi/i);
  assert.match(instructions, /ezafe/i);
  assert.match(instructions, /Do not translate/i);
  assert.doesNotMatch(instructions, /mâfiâ|bidâr|naghsh/);
});

test("English speech instructions keep the original English wording", () => {
  const instructions = speechInstructions("The Godfather wakes at night.");
  assert.match(instructions, /English/i);
  assert.match(instructions, /Do not translate/i);
  assert.doesNotMatch(instructions, /Tehran/i);
});

test("synthesizeSpeech asks for the written text as mp3", async () => {
  let payload: { input?: string; model?: string; response_format?: string; instructions?: string } = {};
  let url = "";
  const fetchImpl: typeof fetch = async (input, init) => {
    url = String(input);
    payload = JSON.parse(String(init?.body));
    return new Response(Uint8Array.from([1, 2, 3]), { status: 200 });
  };
  const clip = await synthesizeSpeech("**سلام**", openai, fetchImpl);
  assert.deepEqual([...clip.audio], [1, 2, 3]);
  assert.equal(clip.contentType, "audio/mpeg");
  assert.equal(url, "https://api.openai.com/v1/audio/speech");
  assert.equal(payload.input, "سلام");
  assert.equal(payload.model, "gpt-4o-mini-tts");
  assert.equal(payload.response_format, "mp3");
  assert.equal(payload.instructions, speechInstructions("سلام"));
});

test("gpt-audio models use streaming chat completions", async () => {
  let url = "";
  let payload: { model?: string; stream?: boolean; modalities?: string[] } = {};
  const fetchImpl: typeof fetch = async (input, init) => {
    url = String(input);
    payload = JSON.parse(String(init?.body));
    const pcm = Buffer.alloc(4);
    const body = `data: ${JSON.stringify({ choices: [{ delta: { audio: { data: pcm.toString("base64") } } }] })}\n\ndata: [DONE]\n`;
    return new Response(body, { status: 200 });
  };
  const clip = await synthesizeSpeech(
    "سلام",
    { baseUrl: "https://api.corvic.ai/openai/v1", model: "gpt-audio-1.5", apiKey: "corvic-key" },
    fetchImpl,
  );
  assert.equal(url, "https://api.corvic.ai/openai/v1/chat/completions");
  assert.equal(payload.model, "gpt-audio-1.5");
  assert.equal(payload.stream, true);
  assert.deepEqual(payload.modalities, ["text", "audio"]);
  assert.equal(clip.contentType, "audio/wav");
  assert.ok(clip.audio.byteLength > 44);
});
