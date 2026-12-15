"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useLang } from "@/lib/lang";
import { loadNativeSpeech, type NativeSpeech } from "@/lib/nativeSpeech";
import type { Msg } from "@/lib/i18n";
import { Button, EmptyState, Icon, Note, PageHeader, Segmented } from "@/components/ui";
import { askAssistantAction, type AssistantTurn } from "@/server/actions/assistant";

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: {
    resultIndex: number;
    results: ArrayLike<{ isFinal?: boolean } & ArrayLike<{ transcript: string }>>;
  }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  onspeechstart: (() => void) | null;
  onspeechend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type SpeechWindow = Window & {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
};

type ChatItem = AssistantTurn & { id: string };
type Phase = "idle" | "listening" | "thinking" | "speaking";
type Mode = "voice" | "text";

/** Pause after last heard audio before we treat the turn as finished. */
const SILENCE_COMMIT_MS = 2200;
/** After the engine reports speech ended, still wait — mid-sentence pauses fire this early. */
const SPEECH_END_COMMIT_MS = 1800;
/** Don’t auto-send until the user has been talking at least this long. */
const MIN_SPEECH_MS = 900;
/** Let the speaker settle before opening the mic again (avoids echo + choppy TTS). */
const POST_SPEECH_MIC_DELAY_MS = 500;
const PRE_SPEECH_DELAY_MS = 180;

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

function speechSupported() {
  const speech = window as SpeechWindow;
  return Boolean(speech.SpeechRecognition || speech.webkitSpeechRecognition);
}

function ttsSupported() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

function useClientFlag(get: () => boolean) {
  return useSyncExternalStore(
    () => () => {},
    get,
    () => false,
  );
}

function pickVoice(lang: "fa" | "en") {
  if (!ttsSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  const want = lang === "fa" ? ["fa-ir", "fa"] : ["en-us", "en-gb", "en"];
  const scored = voices
    .map((voice) => {
      const code = voice.lang.toLowerCase().replace("_", "-");
      const rank = want.findIndex((prefix) => code === prefix || code.startsWith(`${prefix}-`) || code.startsWith(prefix));
      return { voice, rank: rank === -1 ? 99 : rank };
    })
    .filter((item) => item.rank < 99)
    .sort((a, b) => a.rank - b.rank);
  if (!scored.length) return null;
  return (
    scored.find((item) => /female|woman|sara|nazanin|persian|farsi|iran/i.test(item.voice.name))?.voice ||
    scored[0]?.voice ||
    null
  );
}

/** Detect spoken/written language from script — used for STT + TTS, not only the UI toggle. */
function detectTextLang(text: string, fallback: "fa" | "en" = "en"): "fa" | "en" {
  const faChars = (text.match(/[\u0600-\u06FF]/g) || []).length;
  const enChars = (text.match(/[A-Za-z]/g) || []).length;
  if (faChars >= 2 && faChars >= enChars) return "fa";
  if (enChars >= 2 && enChars > faChars) return "en";
  return fallback;
}

function sttLocale(lang: "fa" | "en") {
  return lang === "fa" ? "fa-IR" : "en-US";
}

/** Strip markdown / symbols that make browser TTS stutter or spell aloud. */
function cleanForSpeech(text: string) {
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

function splitForSpeech(text: string) {
  const cleaned = cleanForSpeech(text);
  if (!cleaned) return [];
  const parts = cleaned
    .split(/(?<=[.!?؟…])\s+|\n+/)
    .map((part) => part.trim())
    .filter(Boolean);
  const chunks: string[] = [];
  for (const part of parts.length ? parts : [cleaned]) {
    if (part.length <= 220) {
      chunks.push(part);
      continue;
    }
    let rest = part;
    while (rest.length > 220) {
      let cut = rest.lastIndexOf(" ", 220);
      if (cut < 80) cut = 220;
      chunks.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest) chunks.push(rest);
  }
  return chunks;
}

function speakChunk(text: string, lang: "fa" | "en", voice: SpeechSynthesisVoice | null) {
  return new Promise<void>((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang === "fa" ? "fa-IR" : "en-US";
    utterance.rate = 1;
    utterance.pitch = 1;
    utterance.volume = 1;
    if (voice) utterance.voice = voice;
    utterance.onend = () => resolve();
    utterance.onerror = () => resolve();
    window.speechSynthesis.speak(utterance);
  });
}

export function AssistantView({ configured }: { configured: boolean }) {
  const { t, lang } = useLang();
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
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const itemsRef = useRef(items);
  const phaseRef = useRef(phase);
  const sessionRef = useRef(sessionOn);
  const modeRef = useRef(mode);
  const askLock = useRef(false);
  const shouldSendOnEnd = useRef(false);
  const finalTranscript = useRef("");
  const interimTranscript = useRef("");
  const silenceTimer = useRef<number | null>(null);
  const speakGen = useRef(0);
  const speechStartedAt = useRef(0);
  const lastHeardAt = useRef(0);
  const sttLangRef = useRef<"fa" | "en">("en");
  const switchingStt = useRef(false);
  const pendingSwitchLang = useRef<"fa" | "en">("en");
  const nativeRef = useRef<NativeSpeech | null>(null);
  const [nativeOn, setNativeOn] = useState(false);
  const sttOk = useClientFlag(speechSupported);
  const ttsOk = useClientFlag(ttsSupported);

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

  useEffect(() => {
    if (!ttsOk) return;
    const warm = () => window.speechSynthesis.getVoices();
    warm();
    window.speechSynthesis.addEventListener("voiceschanged", warm);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", warm);
  }, [ttsOk]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const { Capacitor } = await import("@capacitor/core");
      if (!Capacitor.isNativePlatform()) return;
      const engine = await loadNativeSpeech();
      if (cancelled) return;
      nativeRef.current = engine;
      const ok = await engine.available();
      if (cancelled) return;
      setNativeOn(ok);
      if (!ok) {
        setMode("text");
        setError(t("assistantVoiceError"));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [lang]);

  const voiceReady = sttOk || nativeOn;
  const speakReady = ttsOk || nativeOn;

  useEffect(() => {
    if (showTranscript || mode === "text") {
      bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [items, phase, showTranscript, mode]);

  useEffect(() => {
    return () => {
      if (silenceTimer.current) window.clearTimeout(silenceTimer.current);
      recognitionRef.current?.abort();
      speakGen.current += 1;
      if (nativeRef.current) void nativeRef.current.stopSpeaking();
      if (ttsSupported()) window.speechSynthesis.cancel();
    };
  }, []);

  function clearSilenceTimer() {
    if (silenceTimer.current) {
      window.clearTimeout(silenceTimer.current);
      silenceTimer.current = null;
    }
  }

  function capturedSpeech() {
    return [finalTranscript.current, interimTranscript.current].filter(Boolean).join(" ").trim();
  }

  function armSilenceCommit(delayMs: number) {
    clearSilenceTimer();
    if (!capturedSpeech()) return;
    silenceTimer.current = window.setTimeout(() => {
      silenceTimer.current = null;
      if (phaseRef.current !== "listening") return;
      if (!capturedSpeech()) return;
      const now = Date.now();
      const sinceLast = now - lastHeardAt.current;
      const spokenFor = speechStartedAt.current ? now - speechStartedAt.current : 0;
      // Require a longer quiet gap, especially while the question is still short.
      const needed = spokenFor < MIN_SPEECH_MS ? SILENCE_COMMIT_MS + 500 : SILENCE_COMMIT_MS;
      if (sinceLast < needed - 40) {
        armSilenceCommit(Math.max(200, needed - sinceLast));
        return;
      }
      shouldSendOnEnd.current = true;
      recognitionRef.current?.stop();
    }, delayMs);
  }

  function stopSpeech() {
    speakGen.current += 1;
    if (nativeRef.current) void nativeRef.current.stopSpeaking();
    if (ttsSupported()) window.speechSynthesis.cancel();
  }

  function stopListening(opts?: { keepCaption?: boolean }) {
    clearSilenceTimer();
    shouldSendOnEnd.current = false;
    recognitionRef.current?.abort();
    recognitionRef.current = null;
    if (!opts?.keepCaption) setLiveCaption("");
    if (phaseRef.current === "listening") setPhase("idle");
  }

  function endSession() {
    sessionRef.current = false;
    setSessionOn(false);
    shouldSendOnEnd.current = false;
    clearSilenceTimer();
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
    recognitionRef.current?.abort();
    recognitionRef.current = null;
    clearSilenceTimer();

    if (nativeRef.current && modeRef.current === "voice") {
      const speakLang = detectTextLang(text, sttLangRef.current);
      await wait(PRE_SPEECH_DELAY_MS);
      if (gen !== speakGen.current) return;
      const chunks = splitForSpeech(text);
      if (!chunks.length) {
        setPhase("idle");
        void resumeListeningSoon(gen);
        return;
      }
      setTtsNote(null);
      setPhase("speaking");
      for (const chunk of chunks) {
        if (gen !== speakGen.current) return;
        const chunkLang = detectTextLang(chunk, speakLang);
        const result = await nativeRef.current.speak(cleanForSpeech(chunk), chunkLang);
        if (result === "no-voice") {
          setTtsNote(chunkLang === "fa" ? t("assistantNoFaVoice") : t("assistantNoEnVoice"));
          setShowTranscript(true);
          break;
        }
        await wait(80);
      }
      if (gen !== speakGen.current) return;
      setPhase("idle");
      void resumeListeningSoon(gen);
      return;
    }

    if (!ttsOk || modeRef.current !== "voice") {
      setPhase("idle");
      void resumeListeningSoon(gen);
      return;
    }

    // Speak in the reply’s language (never the app UI FA/EN toggle).
    const speakLang = detectTextLang(text, sttLangRef.current);
    const voice = pickVoice(speakLang);
    if (speakLang === "fa" && !voice) {
      setTtsNote(t("assistantNoFaVoice"));
      setShowTranscript(true);
      setPhase("idle");
      void resumeListeningSoon(gen);
      return;
    }
    if (speakLang === "en" && !voice) {
      setTtsNote(t("assistantNoEnVoice"));
      setShowTranscript(true);
      setPhase("idle");
      void resumeListeningSoon(gen);
      return;
    }

    setTtsNote(null);
    if (ttsSupported()) window.speechSynthesis.cancel();
    await wait(PRE_SPEECH_DELAY_MS);
    if (gen !== speakGen.current) return;

    const chunks = splitForSpeech(text);
    if (!chunks.length) {
      setPhase("idle");
      void resumeListeningSoon(gen);
      return;
    }

    setPhase("speaking");
    for (const chunk of chunks) {
      if (gen !== speakGen.current) return;
      const chunkLang = detectTextLang(chunk, speakLang);
      await speakChunk(chunk, chunkLang, pickVoice(chunkLang) || voice);
      await wait(80);
    }

    if (gen !== speakGen.current) return;
    setPhase("idle");
    void resumeListeningSoon(gen);
  }

  async function ask(message: string, opts: { speak: boolean }) {
    const cleaned = message.trim();
    if (!cleaned || !configured || askLock.current) return;
    askLock.current = true;
    clearSilenceTimer();
    shouldSendOnEnd.current = false;
    recognitionRef.current?.abort();
    recognitionRef.current = null;
    stopSpeech();
    setError(null);
    setDraft("");
    setLiveCaption("");
    finalTranscript.current = "";
    interimTranscript.current = "";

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

  function wireRecognition(recognition: SpeechRecognitionLike) {
    recognition.onspeechstart = () => {
      clearSilenceTimer();
      if (!speechStartedAt.current) speechStartedAt.current = Date.now();
      lastHeardAt.current = Date.now();
    };

    recognition.onspeechend = () => {
      armSilenceCommit(SPEECH_END_COMMIT_MS);
    };

    recognition.onresult = (event) => {
      let interim = "";
      let finals = finalTranscript.current;
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const piece = event.results[i];
        const text = piece?.[0]?.transcript ?? "";
        if (piece?.isFinal) finals = `${finals} ${text}`.trim();
        else interim = `${interim} ${text}`.trim();
      }
      finalTranscript.current = finals;
      interimTranscript.current = interim;
      lastHeardAt.current = Date.now();
      if (!speechStartedAt.current) speechStartedAt.current = Date.now();
      const caption = [finals, interim].filter(Boolean).join(" ").trim();
      setLiveCaption(caption);

      const heardLang = detectTextLang(caption, sttLangRef.current);
      if (heardLang !== sttLangRef.current && caption.replace(/\s/g, "").length >= 3) {
        const frozen = [finalTranscript.current, interimTranscript.current].filter(Boolean).join(" ").trim();
        finalTranscript.current = frozen;
        interimTranscript.current = "";
        setLiveCaption(frozen);
        switchingStt.current = true;
        shouldSendOnEnd.current = false;
        clearSilenceTimer();
        setMicLang(heardLang);
        pendingSwitchLang.current = heardLang;
        recognition.stop();
        return;
      }

      if (capturedSpeech()) armSilenceCommit(SILENCE_COMMIT_MS);
    };

    recognition.onerror = (event) => {
      if (event.error === "aborted" || event.error === "no-speech") return;
      if (switchingStt.current) return;
      clearSilenceTimer();
      setError(t("assistantVoiceError"));
      setPhase("idle");
    };

    recognition.onend = () => {
      recognitionRef.current = null;
      clearSilenceTimer();
      if (switchingStt.current) {
        switchingStt.current = false;
        const nextLang = pendingSwitchLang.current;
        window.setTimeout(() => {
          if (!sessionRef.current || askLock.current) return;
          startListening({ preserve: true, lang: nextLang });
        }, 60);
        return;
      }
      const pending = shouldSendOnEnd.current;
      shouldSendOnEnd.current = false;
      if (!pending) {
        if (phaseRef.current === "listening") setPhase("idle");
        return;
      }
      const message = capturedSpeech();
      interimTranscript.current = "";
      setLiveCaption("");
      if (message) void ask(message, { speak: modeRef.current === "voice" });
      else if (sessionRef.current && modeRef.current === "voice") {
        setPhase("idle");
        window.setTimeout(() => {
          if (sessionRef.current && modeRef.current === "voice" && !askLock.current) startListening();
        }, 280);
      } else {
        setPhase("idle");
      }
    };
  }

  function startListening(opts?: { preserve?: boolean; lang?: "fa" | "en" }) {
    if (!configured || (!sttOk && !nativeRef.current) || askLock.current) return;
    if (phaseRef.current === "thinking" || phaseRef.current === "speaking") return;

    stopSpeech();
    clearSilenceTimer();
    recognitionRef.current?.abort();
    if (!opts?.preserve) {
      finalTranscript.current = "";
      interimTranscript.current = "";
      speechStartedAt.current = 0;
      lastHeardAt.current = 0;
      setLiveCaption("");
      // Keep the last mic language across turns; UI/mic control seeds a new session.
      if (!sessionRef.current) sttLangRef.current = opts?.lang || micLang;
      else if (opts?.lang) sttLangRef.current = opts.lang;
    } else if (opts.lang) {
      sttLangRef.current = opts.lang;
    }
    shouldSendOnEnd.current = true;
    switchingStt.current = false;

    if (nativeRef.current) {
      const engine = nativeRef.current;
      const shim: SpeechRecognitionLike = {
        lang: sttLocale(sttLangRef.current),
        continuous: true,
        interimResults: true,
        onresult: null,
        onerror: null,
        onend: null,
        onspeechstart: null,
        onspeechend: null,
        start() {},
        stop() {
          void engine.stopListening().then(() => {
            shim.onend?.();
          });
        },
        abort() {
          void engine.stopListening();
        },
      };
      wireRecognition(shim);
      recognitionRef.current = shim;
      void engine.listen(
        sttLangRef.current,
        (text) => {
          shim.onresult?.({
            resultIndex: 0,
            results: Object.assign([{ 0: { transcript: text }, isFinal: false, length: 1 }], { length: 1 }),
          });
        },
        () => {
          endSession();
          setMode("text");
          setError(t("assistantVoiceError"));
        },
      ).then((started) => {
        if (!started || recognitionRef.current !== shim) return;
        setPhase("listening");
        setSessionOn(true);
        sessionRef.current = true;
        if (opts?.preserve && capturedSpeech()) armSilenceCommit(SILENCE_COMMIT_MS);
      });
      return;
    }

    const speech = window as SpeechWindow;
    const Ctor = speech.SpeechRecognition || speech.webkitSpeechRecognition;
    if (!Ctor) return;

    const recognition = new Ctor();
    recognition.lang = sttLocale(sttLangRef.current);
    recognition.continuous = true;
    recognition.interimResults = true;
    wireRecognition(recognition);
    recognitionRef.current = recognition;
    try {
      recognition.start();
      setPhase("listening");
      setSessionOn(true);
      sessionRef.current = true;
      if (opts?.preserve && capturedSpeech()) armSilenceCommit(SILENCE_COMMIT_MS);
    } catch {
      setPhase("idle");
      setError(t("assistantVoiceError"));
    }
  }

  function onOrbTap() {
    if (!configured) return;
    if (phase === "thinking") return;
    if (phase === "speaking") {
      stopSpeech();
      setPhase("idle");
      startListening();
      return;
    }
    if (phase === "listening") {
      // Manual early send still works.
      clearSilenceTimer();
      shouldSendOnEnd.current = true;
      recognitionRef.current?.stop();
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
                    if (phaseRef.current === "listening") {
                      startListening({ preserve: true, lang: next });
                    }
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
                {!speakReady ? <p className="basis-full text-center text-xs text-muted">{t("assistantNoTts")}</p> : null}
                {ttsNote ? <p className="basis-full text-center text-xs text-muted">{ttsNote}</p> : null}
              </div>

              {!sessionOn && items.length === 0 ? (
                <div className="relative z-[1] flex flex-wrap justify-center gap-2">
                  {SUGGESTIONS.map((item) => (
                    <button
                      key={`${item.key}-en`}
                      type="button"
                      onClick={() => {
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
