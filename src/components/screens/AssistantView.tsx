"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Capacitor } from "@capacitor/core";
import { useLang } from "@/lib/lang";
import { createMicCapture, MAX_RECORD_BYTES, type MicCapture } from "@/lib/micCapture";
import { createNativeMicCapture } from "@/lib/nativeRecorder";
import { speechFilename } from "@/lib/speechFile";
import type { Msg } from "@/lib/i18n";
import { Button, EmptyState, Icon, Note, PageHeader, Segmented } from "@/components/ui";
import { askAssistantAction, type AssistantTurn } from "@/server/actions/assistant";
import { transcribeAssistantAudio } from "@/server/actions/speech";

type ChatItem = AssistantTurn & { id: string };
type Phase = "idle" | "listening" | "thinking" | "speaking";
type Mode = "voice" | "text";

/** Pause after last heard audio before we treat the turn as finished. */
const SILENCE_COMMIT_MS = 2200;
/** Don’t auto-send until the user has been talking at least this long. */
const MIN_SPEECH_MS = 900;
/** Let the speaker settle before opening the mic again (avoids echo + choppy TTS). */
const POST_SPEECH_MIC_DELAY_MS = 500;
const PRE_SPEECH_DELAY_MS = 180;
/** Short silence used only to unlock the speaker during the tap. */
const SILENT_WAV =
  "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";

const SUGGESTIONS: { key: Msg; fa: string; en: string }[] = [
  { key: "assistantSuggestWin", fa: "شرایط برد هر ساید چیه؟", en: "What are the win conditions?" },
  { key: "assistantSuggestExit", fa: "کارت‌های خروج چه کار می‌کنند؟", en: "What do the exit cards do?" },
  { key: "assistantSuggestDay", fa: "ترتیب روز چطوره؟", en: "What is the day order?" },
  { key: "assistantSuggestLeon", fa: "لئون و گادفادر چند شیلد دارند؟", en: "How many shields do Leon and Godfather have?" },
];

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function wait(ms: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function useClientFlag(get: () => boolean) {
  return useSyncExternalStore(
    () => () => {},
    get,
    () => false,
  );
}

function micAvailable() {
  return typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);
}

function nativeApp() {
  return Capacitor.isNativePlatform();
}

export function AssistantView({ configured, speech }: { configured: boolean; speech: boolean }) {
  const { t } = useLang();
  const [mode, setMode] = useState<Mode>("voice");
  const [phase, setPhase] = useState<Phase>("idle");
  const [draft, setDraft] = useState("");
  const [liveCaption, setLiveCaption] = useState("");
  const [items, setItems] = useState<ChatItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ttsNote, setTtsNote] = useState<string | null>(null);
  const [showTranscript, setShowTranscript] = useState(false);
  const [sessionOn, setSessionOn] = useState(false);
  // Mic STT locale only — never seeded from app UI FA/EN.
  const [micLang, setMicLang] = useState<"fa" | "en">("en");
  const bottomRef = useRef<HTMLDivElement>(null);
  const captureRef = useRef<MicCapture | null>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const playerRef = useRef<HTMLAudioElement | null>(null);
  const itemsRef = useRef(items);
  const phaseRef = useRef(phase);
  const sessionRef = useRef(sessionOn);
  const modeRef = useRef(mode);
  const askLock = useRef(false);
  const busyRef = useRef(false);
  const speakGen = useRef(0);
  const primeGen = useRef(0);
  const sttLangRef = useRef<"fa" | "en">("en");
  const micOk = useClientFlag(micAvailable);
  const native = useClientFlag(nativeApp);

  useEffect(() => {
    sttLangRef.current = micLang;
  }, [micLang]);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    sessionRef.current = sessionOn;
  }, [sessionOn]);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const voiceReady = speech && (micOk || native);

  useEffect(() => {
    if (showTranscript || mode === "text") {
      bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [items, phase, showTranscript, mode]);

  useEffect(() => {
    return () => {
      captureRef.current?.abort();
      speakGen.current += 1;
      try {
        sourceRef.current?.stop();
      } catch {
        // already stopped
      }
      playerRef.current?.pause();
    };
  }, []);

  function audioContext() {
    if (!audioRef.current) audioRef.current = new AudioContext();
    return audioRef.current;
  }

  function player() {
    if (!playerRef.current) {
      const audio = new Audio();
      audio.setAttribute("playsinline", "true");
      audio.preload = "auto";
      audio.style.display = "none";
      document.body.appendChild(audio);
      playerRef.current = audio;
    }
    return playerRef.current;
  }

  function releaseMic() {
    captureRef.current?.abort();
    captureRef.current = null;
  }

  function stopSpeech() {
    speakGen.current += 1;
    const source = sourceRef.current;
    sourceRef.current = null;
    if (source) {
      try {
        source.stop();
      } catch {
        // already stopped
      }
    }
    const audio = playerRef.current;
    if (audio && !audio.paused) audio.pause();
  }

  function stopListening() {
    releaseMic();
    if (phaseRef.current === "listening") setPhase("idle");
  }

  function endSession() {
    sessionRef.current = false;
    setSessionOn(false);
    stopListening();
    stopSpeech();
    setPhase("idle");
    setLiveCaption("");
    setTtsNote(null);
  }

  async function resumeListeningSoon(gen: number) {
    await wait(POST_SPEECH_MIC_DELAY_MS);
    if (gen !== speakGen.current) return;
    if (!sessionRef.current || modeRef.current !== "voice") return;
    if (phaseRef.current === "thinking" || askLock.current) return;
    startListening();
  }

  async function speakReply(text: string) {
    const gen = ++speakGen.current;
    releaseMic();
    if (!speech || modeRef.current !== "voice") {
      setPhase("idle");
      void resumeListeningSoon(gen);
      return;
    }

    setTtsNote(null);
    await wait(PRE_SPEECH_DELAY_MS);
    if (gen !== speakGen.current) return;

    try {
      const response = await fetch("/api/assistant/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      if (!response.ok || gen !== speakGen.current) {
        setShowTranscript(true);
        setTtsNote(t("assistantNoTts"));
        setPhase("idle");
        void resumeListeningSoon(gen);
        return;
      }
      const bytes = await response.arrayBuffer();
      if (gen !== speakGen.current) return;
      try {
        await playThroughSpeaker(bytes, gen);
      } catch {
        if (gen !== speakGen.current) return;
        await playThroughContext(bytes, gen);
      }
    } catch {
      if (gen !== speakGen.current) return;
      setShowTranscript(true);
      setTtsNote(t("assistantNoTts"));
    }

    if (gen !== speakGen.current) return;
    sourceRef.current = null;
    setPhase("idle");
    void resumeListeningSoon(gen);
  }

  function playThroughSpeaker(bytes: ArrayBuffer, gen: number) {
    primeGen.current += 1;
    const audio = player();
    const url = URL.createObjectURL(new Blob([bytes], { type: "audio/mpeg" }));
    return new Promise<void>((resolve, reject) => {
      let settled = false;
      const finish = (failed?: unknown) => {
        if (settled) return;
        settled = true;
        audio.onended = null;
        audio.onpause = null;
        audio.onerror = null;
        URL.revokeObjectURL(url);
        if (failed) reject(failed);
        else resolve();
      };
      audio.onended = () => finish();
      audio.onpause = () => {
        if (gen !== speakGen.current) finish();
      };
      audio.onerror = () => finish(new Error("audio"));
      audio.src = url;
      setPhase("speaking");
      void audio.play().catch((error) => finish(error));
    });
  }

  async function playThroughContext(bytes: ArrayBuffer, gen: number) {
    const ctx = audioContext();
    await ctx.resume();
    const buffer = await ctx.decodeAudioData(bytes.slice(0));
    if (gen !== speakGen.current) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    sourceRef.current = source;
    setPhase("speaking");
    await new Promise<void>((resolve) => {
      source.onended = () => resolve();
      source.start();
    });
  }

  async function ask(message: string, opts: { speak: boolean }) {
    const cleaned = message.trim();
    if (!cleaned || !configured || askLock.current) return;
    askLock.current = true;
    releaseMic();
    stopSpeech();
    setError(null);
    setDraft("");
    setLiveCaption("");

    const history = itemsRef.current.map(({ role, content }) => ({ role, content }));
    setItems((prev) => [...prev, { id: uid(), role: "user", content: cleaned }]);
    setPhase("thinking");

    try {
      // Server detects reply language from the question text (not app UI FA/EN).
      const result = await askAssistantAction({ message: cleaned, history });
      if (!result.ok) {
        const code = result.error;
        if (code === "notConfigured") setError(t("assistantOffline"));
        else if (code === "empty") setError(t("assistantEmpty"));
        else if (code === "tooLong") setError(t("assistantTooLong"));
        else setError(code || t("assistantFailed"));
        setPhase("idle");
        return;
      }
      sttLangRef.current = result.lang;
      setMicLang(result.lang);
      setItems((prev) => [...prev, { id: uid(), role: "assistant", content: result.reply }]);
      if (opts.speak) await speakReply(result.reply);
      else setPhase("idle");
    } catch {
      setError(t("assistantFailed"));
      setPhase("idle");
    } finally {
      askLock.current = false;
    }
  }

  async function finishUtterance(blob: Blob) {
    if (busyRef.current || askLock.current) return;
    busyRef.current = true;
    setPhase("thinking");
    setLiveCaption("");
    setError(null);
    if (blob.size > MAX_RECORD_BYTES) {
      setError(t("assistantTooLong"));
      listenAgain();
      return;
    }
    const form = new FormData();
    form.set("audio", new File([blob], speechFilename(blob.type), { type: blob.type || "audio/webm" }));
    form.set("lang", sttLangRef.current);
    try {
      const heard = await transcribeAssistantAudio(form);
      if (!sessionRef.current || modeRef.current !== "voice") return;
      if (!heard.ok || !heard.text.trim()) {
        if (!heard.ok && heard.error !== "empty") {
          setError(heard.error === "tooLong" ? t("assistantTooLong") : t("assistantVoiceError"));
          phaseRef.current = "idle";
          setPhase("idle");
          busyRef.current = false;
          return;
        }
        listenAgain();
        return;
      }
      setLiveCaption(heard.text);
      await ask(heard.text, { speak: true });
    } catch {
      phaseRef.current = "idle";
      setError(blob.size > MAX_RECORD_BYTES ? t("assistantTooLong") : t("assistantVoiceError"));
      setPhase("idle");
    } finally {
      busyRef.current = false;
    }
  }

  function listenAgain() {
    phaseRef.current = "idle";
    setPhase("idle");
    busyRef.current = false;
    if (sessionRef.current && modeRef.current === "voice") startListening();
  }

  function startListening() {
    const onPhone = Capacitor.isNativePlatform();
    if (!configured || !speech || (!onPhone && !micOk) || askLock.current || busyRef.current) return;
    if (phaseRef.current === "thinking" || phaseRef.current === "speaking") return;

    stopSpeech();
    releaseMic();
    setLiveCaption("");
    const onSilence = (blob: Blob) => {
      captureRef.current = null;
      void finishUtterance(blob);
    };
    const capture = onPhone
      ? createNativeMicCapture({
          silenceMs: SILENCE_COMMIT_MS,
          minSpeechMs: MIN_SPEECH_MS,
          onSilence,
        })
      : createMicCapture({
          context: audioContext(),
          silenceMs: SILENCE_COMMIT_MS,
          minSpeechMs: MIN_SPEECH_MS,
          onSilence,
        });
    if (!onPhone) void audioContext().resume();
    captureRef.current = capture;
    void capture.start().then(() => {
      if (captureRef.current !== capture) return;
      setPhase("listening");
      setSessionOn(true);
      sessionRef.current = true;
    }).catch(() => {
      if (captureRef.current === capture) captureRef.current = null;
      setPhase("idle");
      setError(t("assistantVoiceError"));
    });
  }

  function unlockAudio() {
    const ctx = audioContext();
    void ctx.resume();
    const audio = player();
    if (audio.src && audio.src !== SILENT_WAV) return;
    const gen = ++primeGen.current;
    audio.src = SILENT_WAV;
    void audio.play().then(() => {
      if (primeGen.current !== gen) return;
      audio.pause();
    }).catch(() => {
      // The later reply still tries the speaker, then the audio context.
    });
  }

  function onOrbTap() {
    if (!configured) return;
    unlockAudio();
    if (phase === "thinking") return;
    if (phase === "speaking") {
      stopSpeech();
      setPhase("idle");
      startListening();
      return;
    }
    if (phase === "listening") {
      const capture = captureRef.current;
      captureRef.current = null;
      void capture?.stop().then((blob) => {
        if (blob) void finishUtterance(blob);
        else setPhase("idle");
      });
      return;
    }
    startListening();
  }

  function switchMode(next: Mode) {
    if (next === mode) return;
    endSession();
    setMode(next);
    if (next === "text") setShowTranscript(true);
  }

  const phaseLabel =
    phase === "listening"
      ? t("assistantListening")
      : phase === "thinking"
        ? t("assistantThinking")
        : phase === "speaking"
          ? t("assistantSpeaking")
          : sessionOn
            ? t("assistantTapTalk")
            : t("assistantTapStart");

  return (
    <div className="flex flex-1 flex-col gap-4">
      <PageHeader
        title={t("assistant")}
        sub={t("assistantSub")}
        action={
          configured ? (
            <button
              type="button"
              onClick={() => setShowTranscript((open) => !open)}
              className="flex h-11 items-center gap-1.5 rounded-full border border-line bg-raised px-3 text-sm font-semibold"
              aria-pressed={showTranscript}
            >
              <Icon name={showTranscript ? "eyeOff" : "eye"} className="h-4 w-4" />
              {showTranscript ? t("assistantHideTranscript") : t("assistantShowTranscript")}
            </button>
          ) : null
        }
      />

      {!configured ? (
        <EmptyState icon="chat">{t("assistantOffline")}</EmptyState>
      ) : (
        <>
          <Segmented
            value={mode}
            onChange={switchMode}
            options={[
              { value: "voice", label: t("assistantModeVoice") },
              { value: "text", label: t("assistantModeText") },
            ]}
          />

          {mode === "voice" ? (
            <section className="relative flex flex-1 flex-col items-center justify-center gap-5 overflow-hidden rounded-[2rem] border border-line bg-gradient-to-b from-accent/10 via-card to-bg-elev px-4 py-8">
              <div className="absolute inset-x-0 top-0 h-40 bg-[radial-gradient(ellipse_at_top,color-mix(in_oklab,var(--accent)_28%,transparent),transparent_70%)]" aria-hidden />

              <div className="relative z-[1] space-y-3 text-center">
                <div>
                  <p className="text-sm font-semibold text-muted">{t("assistantVoiceTitle")}</p>
                  <p className="mt-1 text-[15px] text-muted/90">{t("assistantVoiceHint")}</p>
                </div>
                <Segmented
                  value={micLang}
                  onChange={(next) => {
                    setMicLang(next);
                    sttLangRef.current = next;
                  }}
                  options={[
                    { value: "en", label: t("assistantMicEn") },
                    { value: "fa", label: t("assistantMicFa") },
                  ]}
                />
                <p className="text-xs text-muted">{t("assistantMicHint")}</p>
              </div>

              <button
                type="button"
                onClick={onOrbTap}
                disabled={phase === "thinking" || (!voiceReady && phase === "idle")}
                aria-label={phaseLabel}
                className="relative z-[1] flex h-44 w-44 items-center justify-center rounded-full outline-none transition active:scale-[0.98] disabled:opacity-50"
              >
                <span
                  className={`absolute inset-0 rounded-full bg-accent/20 ${
                    phase === "speaking" ? "assistant-orb-ring-speak" : phase === "listening" ? "assistant-orb-ring" : ""
                  }`}
                  aria-hidden
                />
                <span
                  className={`absolute inset-3 rounded-full bg-accent/25 ${
                    phase === "speaking" || phase === "listening" ? "assistant-orb-ring" : ""
                  }`}
                  aria-hidden
                />
                <span
                  className={`relative flex h-28 w-28 items-center justify-center rounded-full shadow-lg transition ${
                    phase === "listening"
                      ? "bg-accent text-accent-ink"
                      : phase === "speaking"
                        ? "bg-ink text-bg"
                        : phase === "thinking"
                          ? "bg-raised text-accent"
                          : "bg-raised text-ink"
                  }`}
                >
                  <Icon
                    name={phase === "speaking" ? "chat" : phase === "thinking" ? "clock" : "mic"}
                    className="h-10 w-10"
                  />
                </span>
              </button>

              <div className="relative z-[1] min-h-16 max-w-sm space-y-2 text-center">
                <p className="text-base font-bold">{phaseLabel}</p>
                {liveCaption ? (
                  <p className="rounded-2xl bg-bg/70 px-3 py-2 text-[15px] leading-6 text-ink backdrop-blur-sm">{liveCaption}</p>
                ) : phase === "idle" && !sessionOn ? (
                  <p className="text-sm text-muted">{voiceReady ? t("assistantHelloBody") : t("assistantNoMic")}</p>
                ) : null}
                {phase === "thinking" ? (
                  <p className="inline-flex items-center gap-2 text-sm text-muted">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-accent" />
                    {t("assistantThinking")}
                  </p>
                ) : null}
              </div>

              <div className="relative z-[1] flex flex-wrap items-center justify-center gap-2">
                {sessionOn ? (
                  <Button type="button" variant="secondary" className="!w-auto px-4" onClick={endSession}>
                    {t("assistantEndVoice")}
                  </Button>
                ) : (
                  <Button type="button" className="!w-auto px-5" onClick={onOrbTap} disabled={!voiceReady}>
                    {t("assistantStartVoice")}
                  </Button>
                )}
                {ttsNote ? <p className="basis-full text-center text-xs text-muted">{ttsNote}</p> : null}
              </div>

              {!sessionOn && items.length === 0 ? (
                <div className="relative z-[1] flex flex-wrap justify-center gap-2">
                  {SUGGESTIONS.map((item) => (
                    <button
                      key={`${item.key}-en`}
                      type="button"
                      onClick={() => {
                        unlockAudio();
                        setSessionOn(true);
                        sessionRef.current = true;
                        sttLangRef.current = "en";
                        setMicLang("en");
                        void ask(item.en, { speak: true });
                      }}
                      className="rounded-full border border-line bg-bg/70 px-3.5 py-2 text-sm font-semibold backdrop-blur-sm"
                    >
                      {item.en.length > 42 ? `${item.en.slice(0, 40)}…` : item.en}
                    </button>
                  ))}
                  {SUGGESTIONS.slice(0, 2).map((item) => (
                    <button
                      key={`${item.key}-fa`}
                      type="button"
                      onClick={() => {
                        unlockAudio();
                        setSessionOn(true);
                        sessionRef.current = true;
                        sttLangRef.current = "fa";
                        setMicLang("fa");
                        void ask(item.fa, { speak: true });
                      }}
                      className="rounded-full border border-line bg-bg/70 px-3.5 py-2 text-sm font-semibold backdrop-blur-sm"
                    >
                      {item.fa.length > 42 ? `${item.fa.slice(0, 40)}…` : item.fa}
                    </button>
                  ))}
                </div>
              ) : null}
            </section>
          ) : (
            <>
              {items.length === 0 ? (
                <div className="flex flex-wrap gap-2">
                  {SUGGESTIONS.map((item) => (
                    <button
                      key={`${item.key}-en`}
                      type="button"
                      onClick={() => void ask(item.en, { speak: false })}
                      className="rounded-full border border-line bg-raised px-3.5 py-2 text-start text-sm font-semibold"
                    >
                      {item.en.length > 42 ? `${item.en.slice(0, 40)}…` : item.en}
                    </button>
                  ))}
                  {SUGGESTIONS.slice(0, 2).map((item) => (
                    <button
                      key={`${item.key}-fa`}
                      type="button"
                      onClick={() => void ask(item.fa, { speak: false })}
                      className="rounded-full border border-line bg-raised px-3.5 py-2 text-start text-sm font-semibold"
                    >
                      {item.fa.length > 42 ? `${item.fa.slice(0, 40)}…` : item.fa}
                    </button>
                  ))}
                </div>
              ) : null}
            </>
          )}

          {(showTranscript || mode === "text") && items.length > 0 ? (
            <div className={`flex flex-col gap-3 ${mode === "voice" ? "max-h-64 overflow-y-auto rounded-3xl border border-line bg-card/80 p-3" : ""}`}>
              {mode === "voice" ? <p className="px-1 text-xs font-semibold text-muted">{t("assistantTranscript")}</p> : null}
              {items.map((item) => (
                <div
                  key={item.id}
                  className={`max-w-[92%] rounded-3xl px-4 py-3 text-[15px] leading-7 whitespace-pre-wrap ${
                    item.role === "user"
                      ? "ms-auto bg-accent text-accent-ink"
                      : "me-auto border border-line bg-card text-ink"
                  }`}
                >
                  {item.content}
                </div>
              ))}
              {phase === "thinking" && mode === "text" ? (
                <div className="me-auto flex items-center gap-2 rounded-3xl border border-line bg-card px-4 py-3 text-sm text-muted">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-accent" />
                  {t("assistantThinking")}
                </div>
              ) : null}
              <div ref={bottomRef} />
            </div>
          ) : null}

          {error ? <Note tone="danger">{error}</Note> : null}

          {mode === "text" ? (
            <div className="mt-auto space-y-2 border-t border-line pt-3">
              <div className="flex items-end gap-2">
                <label className="block min-w-0 flex-1">
                  <span className="sr-only">{t("assistantPlaceholder")}</span>
                  <textarea
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.shiftKey) {
                        event.preventDefault();
                        void ask(draft, { speak: false });
                      }
                    }}
                    rows={2}
                    placeholder={t("assistantPlaceholder")}
                    className="max-h-36 min-h-12 w-full resize-none rounded-2xl border border-line bg-bg-elev px-4 py-3 text-base text-ink outline-none placeholder:text-muted/60 focus:border-accent"
                  />
                </label>
                <Button
                  type="button"
                  className="!w-auto shrink-0 px-4"
                  disabled={!draft.trim() || phase === "thinking"}
                  onClick={() => void ask(draft, { speak: false })}
                >
                  {t("assistantSend")}
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
