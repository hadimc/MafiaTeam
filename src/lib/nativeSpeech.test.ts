import assert from "node:assert/strict";
import test from "node:test";
import { createNativeSpeech, speechLocale, type SpeechPlugin, type TtsPlugin } from "./nativeSpeech";

function plugins(overrides?: {
  speech?: Partial<SpeechPlugin>;
  tts?: Partial<TtsPlugin>;
}) {
  const calls: { start?: { language: string; partialResults: boolean; popup: boolean }; spoken?: { text: string; lang: string } } = {};
  const listeners: {
    partialResults?: (data: { matches: string[] }) => void;
    listeningState?: (data: { status: "started" | "stopped" }) => void;
  } = {};
  const speech: SpeechPlugin = {
    available: async () => ({ available: true }),
    checkPermissions: async () => ({ speechRecognition: "granted" }),
    requestPermissions: async () => ({ speechRecognition: "granted" }),
    start: async (opts) => {
      calls.start = opts;
      return {};
    },
    stop: async () => {},
    isListening: async () => ({ listening: true }),
    addListener: async (event, cb) => {
      if (event === "partialResults") listeners.partialResults = cb as (data: { matches: string[] }) => void;
      else listeners.listeningState = cb as (data: { status: "started" | "stopped" }) => void;
      return {
        remove: async () => {
          if (event === "partialResults") delete listeners.partialResults;
          else delete listeners.listeningState;
        },
      };
    },
    removeAllListeners: async () => {},
    ...overrides?.speech,
  };
  const tts: TtsPlugin = {
    speak: async (opts) => {
      calls.spoken = { text: opts.text, lang: opts.lang };
    },
    stop: async () => {},
    isLanguageSupported: async ({ lang }) => ({ supported: lang === "en-US" || lang === "fa-IR" }),
    ...overrides?.tts,
  };
  return {
    speech,
    tts,
    calls,
    emit: (text: string) => listeners.partialResults?.({ matches: [text] }),
    emitState: (status: "started" | "stopped") => listeners.listeningState?.({ status }),
  };
}

test("speechLocale maps assistant languages", () => {
  assert.equal(speechLocale("fa"), "fa-IR");
  assert.equal(speechLocale("en"), "en-US");
});

test("available is false without a recognizer", async () => {
  const fake = plugins({ speech: { available: async () => ({ available: false }) } });
  const engine = createNativeSpeech(fake);
  assert.equal(await engine.available(), false);
});

test("available is false when neither speaking voice exists", async () => {
  const fake = plugins({
    tts: { isLanguageSupported: async () => ({ supported: false }) },
  });
  const engine = createNativeSpeech(fake);
  assert.equal(await engine.available(), false);
});

test("listen requests permission and does not start when denied", async () => {
  let started = false;
  const fake = plugins({
    speech: {
      checkPermissions: async () => ({ speechRecognition: "prompt" }),
      requestPermissions: async () => ({ speechRecognition: "denied" }),
      start: async () => {
        started = true;
        return {};
      },
    },
  });
  const reasons: string[] = [];
  const engine = createNativeSpeech(fake);
  const ok = await engine.listen("en", () => {}, (reason) => reasons.push(reason));
  assert.equal(ok, false);
  assert.equal(started, false);
  assert.deepEqual(reasons, ["permission"]);
});

test("listen starts Persian recognition and forwards one partial", async () => {
  const fake = plugins();
  const heard: string[] = [];
  const engine = createNativeSpeech(fake);
  const ok = await engine.listen("fa", (text) => heard.push(text), () => {});
  fake.emit("سلام");
  assert.equal(ok, true);
  assert.deepEqual(fake.calls.start, { language: "fa-IR", partialResults: true, popup: false });
  assert.deepEqual(heard, ["سلام"]);
});

test("a partial after stopListening is ignored", async () => {
  const fake = plugins();
  const heard: string[] = [];
  const engine = createNativeSpeech(fake);
  await engine.listen("en", (text) => heard.push(text), () => {});
  await engine.stopListening();
  fake.emit("too late");
  assert.deepEqual(heard, []);
});

test("listen fails when recognition stops before any words", async () => {
  const fake = plugins();
  const reasons: string[] = [];
  const engine = createNativeSpeech(fake);
  const ok = await engine.listen("en", () => {}, (reason) => reasons.push(reason));
  assert.equal(ok, true);
  fake.emitState("stopped");
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual(reasons, ["failed"]);
});

test("listen fails when the recognizer stops as soon as it starts", async () => {
  const fake = plugins({
    speech: { isListening: async () => ({ listening: false }) },
  });
  const reasons: string[] = [];
  const engine = createNativeSpeech(fake);
  const ok = await engine.listen("en", () => {}, (reason) => reasons.push(reason));
  assert.equal(ok, false);
  assert.deepEqual(reasons, ["failed"]);
});

test("a partial after start fails is ignored", async () => {
  const fake = plugins({
    speech: {
      start: async () => {
        throw new Error("start failed");
      },
    },
  });
  const heard: string[] = [];
  const reasons: string[] = [];
  const engine = createNativeSpeech(fake);
  const ok = await engine.listen("en", (text) => heard.push(text), (reason) => reasons.push(reason));
  fake.emit("too late");
  assert.equal(ok, false);
  assert.deepEqual(reasons, ["failed"]);
  assert.deepEqual(heard, []);
});

test("speak skips a missing voice", async () => {
  let spoken = false;
  const fake = plugins({
    tts: {
      isLanguageSupported: async ({ lang }) => ({ supported: lang !== "fa-IR" }),
      speak: async () => {
        spoken = true;
      },
    },
  });
  const engine = createNativeSpeech(fake);
  assert.equal(await engine.speak("سلام", "fa"), "no-voice");
  assert.equal(spoken, false);
});

test("speak uses the matching locale", async () => {
  const fake = plugins();
  const engine = createNativeSpeech(fake);
  assert.equal(await engine.speak("Hello", "en"), "spoken");
  assert.deepEqual(fake.calls.spoken, { text: "Hello", lang: "en-US" });
});
