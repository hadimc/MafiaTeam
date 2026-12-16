export const SPEECH_LEVEL = 0.015;
/** iOS/Android metering is in dBFS. Speech sits above this; room tone usually does not. */
export const SPEECH_DB = -35;

export function isSpeechDb(db: number) {
  return Number.isFinite(db) && db >= SPEECH_DB;
}
/** Safety stop so a missed pause cannot grow a clip past the upload limit. */
export const MAX_RECORD_MS = 24_000;
export const MAX_RECORD_BYTES = 1_500_000;

/** True when the clip should be sent: a real pause, or the safety limit. */
export function clipShouldStop(input: {
  now: number;
  startedAt: number;
  speechAt: number;
  lastLoudAt: number;
  silenceMs: number;
  minSpeechMs: number;
  maxMs: number;
  bytes: number;
  maxBytes: number;
}) {
  if (input.bytes >= input.maxBytes) return true;
  if (input.startedAt > 0 && input.now - input.startedAt >= input.maxMs) return true;
  if (!input.speechAt) return false;
  if (input.now - input.speechAt < input.minSpeechMs) return false;
  return input.now - input.lastLoudAt >= input.silenceMs;
}

/** Root-mean-square of an analyser time-domain frame. Silence is near 0. */
export function levelFromTimeDomain(samples: Uint8Array) {
  let sum = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const v = (samples[i]! - 128) / 128;
    sum += v * v;
  }
  return Math.sqrt(sum / Math.max(1, samples.length));
}

export function preferredRecorderType() {
  if (typeof MediaRecorder === "undefined") return "";
  const types = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
  return types.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

export type MicCapture = {
  start: () => Promise<void>;
  /** Stop and return the clip. A second call returns null. */
  stop: () => Promise<Blob | null>;
  abort: () => void;
};

/**
 * Record the microphone and hand back one clip after a quiet gap, or when stop() is called.
 * The AudioContext must already be running from a user gesture so later playback is allowed.
 */
export function createMicCapture(opts: {
  context: AudioContext;
  silenceMs: number;
  minSpeechMs: number;
  onSilence: (blob: Blob) => void;
}): MicCapture {
  let stream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  let timer: number | null = null;
  let chunks: Blob[] = [];
  let speechAt = 0;
  let lastLoudAt = 0;
  let startedAt = 0;
  let bytes = 0;
  let done = false;
  let mime = "";

  function clearTimer() {
    if (timer !== null) window.clearInterval(timer);
    timer = null;
  }

  function releaseStream() {
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
  }

  function blobFromChunks() {
    if (!chunks.length) return null;
    const blob = new Blob(chunks, { type: recorder?.mimeType || mime || "audio/webm" });
    return blob.size > 0 ? blob : null;
  }

  function finish(): Promise<Blob | null> {
    if (done) return Promise.resolve(null);
    done = true;
    clearTimer();
    const rec = recorder;
    if (!rec || rec.state === "inactive") {
      const blob = blobFromChunks();
      releaseStream();
      return Promise.resolve(blob);
    }
    return new Promise((resolve) => {
      rec.onstop = () => {
        resolve(blobFromChunks());
        releaseStream();
      };
      rec.stop();
    });
  }

  return {
    async start() {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      mime = preferredRecorderType();
      recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunks = [];
      recorder.ondataavailable = (event) => {
        if (!event.data.size) return;
        chunks.push(event.data);
        bytes += event.data.size;
      };
      try {
        recorder.start(250);
      } catch {
        recorder.start();
      }
      startedAt = Date.now();

      // Do not connect this graph to the speakers. On iOS that trips echo
      // cancellation and the recording comes back silent.
      const source = opts.context.createMediaStreamSource(stream);
      const analyser = opts.context.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
      const samples = new Uint8Array(analyser.fftSize);

      function detach() {
        try { source.disconnect(); } catch { /* already detached */ }
      }

      timer = window.setInterval(() => {
        if (done) return;
        analyser.getByteTimeDomainData(samples);
        const now = Date.now();
        if (levelFromTimeDomain(samples) >= SPEECH_LEVEL) {
          if (!speechAt) speechAt = now;
          lastLoudAt = now;
        }
        if (!clipShouldStop({
          now,
          startedAt,
          speechAt,
          lastLoudAt,
          silenceMs: opts.silenceMs,
          minSpeechMs: opts.minSpeechMs,
          maxMs: MAX_RECORD_MS,
          bytes,
          maxBytes: MAX_RECORD_BYTES,
        })) return;
        void finish().then((blob) => {
          detach();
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
      if (recorder && recorder.state !== "inactive") recorder.stop();
      releaseStream();
    },
  };
}
