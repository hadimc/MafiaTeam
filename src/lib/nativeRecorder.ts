import {
  clipShouldStop,
  isSpeechDb,
  MAX_RECORD_BYTES,
  MAX_RECORD_MS,
  type MicCapture,
} from "./micCapture";
import { MafiaShell } from "./mafiaShell";

function blobFromBase64(base64: string, mime: string) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

/** Record with the phone's audio engine. Levels come from the native meter, not the web view mic. */
export function createNativeMicCapture(opts: {
  silenceMs: number;
  minSpeechMs: number;
  onSilence: (blob: Blob) => void;
}): MicCapture {
  let speechAt = 0;
  let lastLoudAt = 0;
  let startedAt = 0;
  let lastDb = -160;
  let done = false;
  let timer: number | null = null;
  let removeListener: (() => void) | null = null;

  function clearTimer() {
    if (timer !== null) window.clearInterval(timer);
    timer = null;
  }

  async function finish(): Promise<Blob | null> {
    if (done) return null;
    done = true;
    clearTimer();
    removeListener?.();
    removeListener = null;
    const result = await MafiaShell.stopRecording();
    if (!result.base64) return null;
    return blobFromBase64(result.base64, result.mime || "audio/mp4");
  }

  return {
    async start() {
      startedAt = Date.now();
      const handle = await MafiaShell.addListener("level", (event) => {
        lastDb = event.db;
      });
      removeListener = () => {
        void handle.remove();
      };
      try {
        await MafiaShell.startRecording();
      } catch (error) {
        removeListener();
        removeListener = null;
        throw error;
      }
      timer = window.setInterval(() => {
        if (done) return;
        const now = Date.now();
        if (isSpeechDb(lastDb)) {
          if (!speechAt) speechAt = now;
          lastLoudAt = now;
        }
        if (
          !clipShouldStop({
            now,
            startedAt,
            speechAt,
            lastLoudAt,
            silenceMs: opts.silenceMs,
            minSpeechMs: opts.minSpeechMs,
            maxMs: MAX_RECORD_MS,
            bytes: 0,
            maxBytes: MAX_RECORD_BYTES,
          })
        ) {
          return;
        }
        void finish().then((blob) => {
          if (blob && blob.size > 1000) opts.onSilence(blob);
        });
      }, 100);
    },

    async stop() {
      const spoke = speechAt > 0;
      const blob = await finish();
      if (!blob) return null;
      if (spoke || blob.size > 1000) return blob;
      return null;
    },

    abort() {
      done = true;
      clearTimer();
      removeListener?.();
      removeListener = null;
      void MafiaShell.stopRecording().catch(() => undefined);
    },
  };
}
