import assert from "node:assert/strict";
import test from "node:test";
import { cleanForSpeech, speechConfig, speechInstructions, synthesizeSpeech, transcribeAudio } from "./openaiSpeech";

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

test("transcribeAudio posts the clip and lets the model detect the language", async () => {
  process.env.OPENAI_API_KEY = "test-key";
  const seen = { url: "", model: "", language: "", auth: "" };
  const fetchImpl: typeof fetch = async (input, init) => {
    const body = init?.body as FormData;
    seen.url = String(input);
    seen.model = String(body.get("model"));
    seen.language = String(body.get("language"));
    seen.auth = String((init?.headers as Record<string, string>).Authorization);
    return new Response(JSON.stringify({ text: "چهار مافیا" }), { status: 200 });
  };
  const text = await transcribeAudio(new Blob(["abc"], { type: "audio/webm" }), fetchImpl);
  assert.equal(text, "چهار مافیا");
  assert.equal(seen.url, "https://api.openai.com/v1/audio/transcriptions");
  assert.equal(seen.model, "gpt-4o-mini-transcribe");
  assert.equal(seen.language, "null");
  assert.equal(seen.auth, "Bearer test-key");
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
  process.env.OPENAI_API_KEY = "test-key";
  let payload: { input?: string; model?: string; response_format?: string; instructions?: string } = {};
  const fetchImpl: typeof fetch = async (_input, init) => {
    payload = JSON.parse(String(init?.body));
    return new Response(Uint8Array.from([1, 2, 3]), { status: 200 });
  };
  const audio = await synthesizeSpeech("**سلام**", fetchImpl);
  assert.deepEqual([...audio], [1, 2, 3]);
  assert.equal(payload.input, "سلام");
  assert.equal(payload.model, "gpt-4o-mini-tts");
  assert.equal(payload.response_format, "mp3");
  assert.equal(payload.instructions, speechInstructions("سلام"));
});
