export type SpeechLang = "fa" | "en";
export type SpeechErrorReason = "permission" | "unavailable" | "failed";
export type SpeakResult = "spoken" | "no-voice";

export type SpeechPlugin = {
  available: () => Promise<{ available: boolean }>;
  checkPermissions: () => Promise<{ speechRecognition: string }>;
  requestPermissions: () => Promise<{ speechRecognition: string }>;
  start: (opts: { language: string; partialResults: boolean; popup: boolean }) => Promise<{ matches?: string[] }>;
  stop: () => Promise<void>;
  isListening: () => Promise<{ listening: boolean }>;
  addListener(
    event: "partialResults",
    cb: (data: { matches: string[] }) => void,
  ): Promise<{ remove: () => Promise<void> | void }>;
  addListener(
    event: "listeningState",
    cb: (data: { status: "started" | "stopped" }) => void,
  ): Promise<{ remove: () => Promise<void> | void }>;
  removeAllListeners: () => Promise<void>;
};

export type TtsPlugin = {
  speak: (opts: { text: string; lang: string; rate: number }) => Promise<void>;
  stop: () => Promise<void>;
  isLanguageSupported: (opts: { lang: string }) => Promise<{ supported: boolean }>;
};

export type NativeSpeech = {
  available: () => Promise<boolean>;
  listen: (
    lang: SpeechLang,
    onPartial: (text: string) => void,
    onError: (reason: SpeechErrorReason) => void,
  ) => Promise<boolean>;
  stopListening: () => Promise<void>;
  speak: (text: string, lang: SpeechLang) => Promise<SpeakResult>;
  stopSpeaking: () => Promise<void>;
};

export function speechLocale(lang: SpeechLang): "fa-IR" | "en-US" {
  return lang === "fa" ? "fa-IR" : "en-US";
}

export function createNativeSpeech(plugins: { speech: SpeechPlugin; tts: TtsPlugin }): NativeSpeech {
  let generation = 0;
  let partial: { remove: () => Promise<void> | void } | null = null;
  let state: { remove: () => Promise<void> | void } | null = null;

  async function stopListening() {
    generation += 1;
    const handles = [partial, state];
    partial = null;
    state = null;
    for (const handle of handles) {
      if (handle) await handle.remove();
    }
    await plugins.speech.stop().catch(() => undefined);
  }

  return {
    async available() {
      const rec = await plugins.speech.available();
      if (!rec.available) return false;
      const fa = await plugins.tts.isLanguageSupported({ lang: "fa-IR" });
      const en = await plugins.tts.isLanguageSupported({ lang: "en-US" });
      return fa.supported || en.supported;
    },

    async listen(lang, onPartial, onError) {
      const rec = await plugins.speech.available();
      if (!rec.available) {
        onError("unavailable");
        return false;
      }
      let permission = await plugins.speech.checkPermissions();
      if (permission.speechRecognition !== "granted") {
        permission = await plugins.speech.requestPermissions();
      }
      if (permission.speechRecognition !== "granted") {
        onError("permission");
        return false;
      }

      await stopListening();
      const gen = generation;
      let heard = false;
      partial = await plugins.speech.addListener("partialResults", (data) => {
        if (gen !== generation) return;
        const text = (data.matches?.[0] ?? "").trim();
        if (!text) return;
        heard = true;
        onPartial(text);
      });
      state = await plugins.speech.addListener("listeningState", (data) => {
        if (gen !== generation || data.status !== "stopped" || heard) return;
        // stopListening advances the generation, so report the failure after it returns.
        void stopListening().then(() => onError("failed"));
      });
      try {
        await plugins.speech.start({
          language: speechLocale(lang),
          partialResults: true,
          popup: false,
        });
      } catch {
        await stopListening();
        onError("failed");
        return false;
      }

      // The iOS plugin resolves as soon as the audio engine starts, then
      // rejects later if the recognizer cannot be created. That rejection
      // never reaches this promise, so confirm the engine is still up.
      await new Promise((resolve) => setTimeout(resolve, 200));
      if (gen !== generation) return false;
      const running = await plugins.speech.isListening().catch(() => ({ listening: false }));
      if (!running.listening) {
        await stopListening();
        onError("failed");
        return false;
      }
      return true;
    },

    stopListening,

    async speak(text, lang) {
      const locale = speechLocale(lang);
      const supported = await plugins.tts.isLanguageSupported({ lang: locale });
      if (!supported.supported) return "no-voice";
      await plugins.tts.speak({ text, lang: locale, rate: 1 });
      return "spoken";
    },

    async stopSpeaking() {
      await plugins.tts.stop();
    },
  };
}

export async function loadNativeSpeech(): Promise<NativeSpeech> {
  const { SpeechRecognition } = await import("@capacitor-community/speech-recognition");
  const { TextToSpeech } = await import("@capacitor-community/text-to-speech");
  return createNativeSpeech({ speech: SpeechRecognition, tts: TextToSpeech });
}
