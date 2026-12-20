# Mobile Shell Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an iOS Capacitor shell that loads the existing MafiaTeam site, keeps an app session for 90 days, and runs the assistant’s voice loop through iOS speech.

**Architecture:** `mobile/` is a Capacitor 9 iOS app whose web view loads the Next.js server (`CAP_SERVER_URL`, or `https://mafiabazi.fly.dev`). The website stays the product. Inside the native app, a client component renews `mt_session`, and `AssistantView` swaps browser speech for `src/lib/nativeSpeech.ts`.

**Tech Stack:** Next.js 16, React 19, jose cookie sessions, node:test via `npx tsx --test`, Capacitor 9.2.0, `@capacitor/app` 9.0.2, `@capacitor-community/speech-recognition` 9.0.0, `@capacitor-community/text-to-speech` 9.0.0, Xcode 26.6, iPhone 17 simulator on iOS 26.5.

## Global Constraints

- Shell is a Capacitor 9 iOS app in `mobile/`. No Android target in this plan.
- App id is `app.mafiabazi.mobile`. Display name is `MafiaTeam`.
- The web view loads a live server. It does not bundle a static export of Next.js.
- Simulator URL is `http://localhost:3000` via `CAP_SERVER_URL`. Release URL is `https://mafiabazi.fly.dev` when `CAP_SERVER_URL` is unset.
- `server.url` is baked in when the shell is synced. Changing it means syncing again.
- `server.cleartext` is `true` for this plan so the simulator can load HTTP. Limiting cleartext to debug builds is out of scope.
- Same `mt_session` cookie. The app renews it to 90 days. The website stays on 14 days.
- The cookie is `secure` only when `NODE_ENV === "production"`.
- The website keeps its browser speech path. iOS speech runs only when `Capacitor.isNativePlatform()` is true.
- Plugin versions: `@capacitor/core` 9.2.0, `@capacitor/ios` 9.2.0, `@capacitor/app` 9.0.2, `@capacitor-community/speech-recognition` 9.0.0, `@capacitor-community/text-to-speech` 9.0.0.
- No offline play, push notifications, native screen rewrites, or store submission.
- Spec: `docs/superpowers/specs/2026-12-15-mobile-shell-design.md`.

## File map

| File | Responsibility |
|---|---|
| `src/lib/sessionLifetime.ts` | 14-day and 90-day lifetimes, cookie max-age, JWT expiry, secure flag, renew decision |
| `src/lib/auth.ts` | `setSession` uses that lifetime |
| `src/server/actions/session.ts` | `renewAppSession` server action |
| `src/lib/nativeSession.ts` | When a native launch or resume should renew |
| `src/components/NativeSession.tsx` | Calls the action from the root layout only inside the app |
| `src/app/layout.tsx` | Mounts `NativeSession` |
| `src/lib/nativeSpeech.ts` | iOS listen / speak adapter |
| `src/components/screens/AssistantView.tsx` | Uses the adapter inside the app; browser speech unchanged |
| `mobile/package.json` | Capacitor CLI and native plugins |
| `mobile/capacitor.config.ts` | App id, name, baked server URL, cleartext, error page |
| `mobile/errorPage.mjs` | HTML for the unreachable-server page |
| `mobile/write-shell-pages.mjs` | Writes `www/index.html` and `www/error.html` before sync |
| `mobile/ios/App/App/Info.plist` | Microphone and speech-recognition usage strings |
| `.gitignore` | Ignores `mobile/node_modules` |
| `README.md` | Simulator run steps |

---

### Task 1: Session lifetime

**Files:**
- Create: `src/lib/sessionLifetime.ts`
- Create: `src/lib/sessionLifetime.test.ts`
- Modify: `src/lib/auth.ts` (`setSession`)

**Interfaces:**
- Consumes: nothing
- Produces:
  - `WEB_SESSION_DAYS = 14`
  - `APP_SESSION_DAYS = 90`
  - `sessionCookieMaxAge(days: number): number`
  - `sessionExpiresIn(days: number): string`
  - `sessionCookieSecure(nodeEnv: string | undefined): boolean`
  - `planSessionRenew(user: { id: string } | null): { ok: true; days: number } | { ok: false; error: "signedOut" }`
  - `setSession(input: { id: string; activeGroupId?: string | null; days?: number }): Promise<void>` — omitted `days` means 14

- [ ] **Step 1: Write the failing test**

Create `src/lib/sessionLifetime.test.ts`:

```ts
import assert from "node:assert/strict";
import test from "node:test";
import {
  APP_SESSION_DAYS,
  WEB_SESSION_DAYS,
  planSessionRenew,
  sessionCookieMaxAge,
  sessionCookieSecure,
  sessionExpiresIn,
} from "./sessionLifetime";

test("website session stays 14 days", () => {
  assert.equal(WEB_SESSION_DAYS, 14);
  assert.equal(sessionCookieMaxAge(WEB_SESSION_DAYS), 1_209_600);
  assert.equal(sessionExpiresIn(WEB_SESSION_DAYS), "14d");
});

test("app session is 90 days", () => {
  assert.equal(APP_SESSION_DAYS, 90);
  assert.equal(sessionCookieMaxAge(APP_SESSION_DAYS), 7_776_000);
  assert.equal(sessionExpiresIn(APP_SESSION_DAYS), "90d");
});

test("cookie is secure only in production", () => {
  assert.equal(sessionCookieSecure("production"), true);
  assert.equal(sessionCookieSecure("development"), false);
  assert.equal(sessionCookieSecure("test"), false);
  assert.equal(sessionCookieSecure(undefined), false);
});

test("renew requires a signed-in user and uses the app lifetime", () => {
  assert.deepEqual(planSessionRenew(null), { ok: false, error: "signedOut" });
  assert.deepEqual(planSessionRenew({ id: "user-1" }), { ok: true, days: 90 });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx tsx --test src/lib/sessionLifetime.test.ts`

Expected: FAIL. The module `./sessionLifetime` cannot be found.

- [ ] **Step 3: Write the lifetime module**

Create `src/lib/sessionLifetime.ts`:

```ts
export const WEB_SESSION_DAYS = 14;
export const APP_SESSION_DAYS = 90;

export function sessionCookieMaxAge(days: number): number {
  return days * 24 * 60 * 60;
}

export function sessionExpiresIn(days: number): string {
  return `${days}d`;
}

export function sessionCookieSecure(nodeEnv: string | undefined): boolean {
  return nodeEnv === "production";
}

export function planSessionRenew(
  user: { id: string } | null,
): { ok: true; days: number } | { ok: false; error: "signedOut" } {
  if (!user) return { ok: false, error: "signedOut" };
  return { ok: true, days: APP_SESSION_DAYS };
}
```

- [ ] **Step 4: Teach `setSession` to take a lifetime**

In `src/lib/auth.ts`, add this import next to the existing imports:

```ts
import {
  WEB_SESSION_DAYS,
  sessionCookieMaxAge,
  sessionCookieSecure,
  sessionExpiresIn,
} from "./sessionLifetime";
```

Replace `setSession` with:

```ts
export async function setSession(input: {
  id: string;
  activeGroupId?: string | null;
  days?: number;
}) {
  const days = input.days ?? WEB_SESSION_DAYS;
  const token = await new SignJWT({
    id: input.id,
    activeGroupId: input.activeGroupId ?? null,
  } satisfies SessionPayload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(sessionExpiresIn(days))
    .sign(secret());
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: sessionCookieSecure(process.env.NODE_ENV),
    maxAge: sessionCookieMaxAge(days),
  });
}
```

Do not pass `days` from `loginAction` or `setActiveGroupId`. Omitted `days` keeps the website at 14 days.

- [ ] **Step 5: Run the test to verify it passes**

Run: `npx tsx --test src/lib/sessionLifetime.test.ts`

Expected: 4 tests pass.

- [ ] **Step 6: Commit**

```bash
git add src/lib/sessionLifetime.ts src/lib/sessionLifetime.test.ts src/lib/auth.ts
git commit -m "$(cat <<'EOF'
Let a session choose a 14-day or 90-day lifetime.

EOF
)"
```

---

### Task 2: Renew the app session on launch and resume

**Files:**
- Create: `src/server/actions/session.ts`
- Create: `src/lib/nativeSession.ts`
- Create: `src/lib/nativeSession.test.ts`
- Create: `src/components/NativeSession.tsx`
- Modify: `src/app/layout.tsx`

**Interfaces:**
- Consumes: `planSessionRenew`, `APP_SESSION_DAYS`, `setSession`, `getSessionUser` (`SessionUser` has `id` and `activeGroupId`)
- Produces:
  - `shouldRenewOnLaunch(isNative: boolean): boolean`
  - `shouldRenewOnState(isNative: boolean, isActive: boolean): boolean`
  - `renewAppSession(): Promise<{ ok: true } | { ok: false; error: "signedOut" }>`
  - Client component `NativeSession` that renders `null`

- [ ] **Step 1: Write the failing test**

Create `src/lib/nativeSession.test.ts`:

```ts
import assert from "node:assert/strict";
import test from "node:test";
import { shouldRenewOnLaunch, shouldRenewOnState } from "./nativeSession";

test("only the native app renews on launch", () => {
  assert.equal(shouldRenewOnLaunch(true), true);
  assert.equal(shouldRenewOnLaunch(false), false);
});

test("a native app renews when it becomes active", () => {
  assert.equal(shouldRenewOnState(true, true), true);
  assert.equal(shouldRenewOnState(true, false), false);
  assert.equal(shouldRenewOnState(false, true), false);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx tsx --test src/lib/nativeSession.test.ts`

Expected: FAIL. The module `./nativeSession` cannot be found.

- [ ] **Step 3: Write the gate and the server action**

Create `src/lib/nativeSession.ts`:

```ts
export function shouldRenewOnLaunch(isNative: boolean): boolean {
  return isNative;
}

export function shouldRenewOnState(isNative: boolean, isActive: boolean): boolean {
  return isNative && isActive;
}
```

Create `src/server/actions/session.ts`:

```ts
"use server";

import { getSessionUser, setSession } from "@/lib/auth";
import { planSessionRenew } from "@/lib/sessionLifetime";

export async function renewAppSession(): Promise<{ ok: true } | { ok: false; error: "signedOut" }> {
  const user = await getSessionUser();
  const plan = planSessionRenew(user);
  if (!plan.ok || !user) return { ok: false, error: "signedOut" };
  await setSession({
    id: user.id,
    activeGroupId: user.activeGroupId,
    days: plan.days,
  });
  return { ok: true };
}
```

- [ ] **Step 4: Mount the client refresher**

Create `src/components/NativeSession.tsx`:

```tsx
"use client";

import { useEffect } from "react";
import { shouldRenewOnLaunch, shouldRenewOnState } from "@/lib/nativeSession";
import { renewAppSession } from "@/server/actions/session";

export function NativeSession() {
  useEffect(() => {
    let remove: (() => void) | undefined;
    let cancelled = false;

    void (async () => {
      const { Capacitor } = await import("@capacitor/core");
      const native = Capacitor.isNativePlatform();
      if (!shouldRenewOnLaunch(native) || cancelled) return;
      await renewAppSession();
      const { App } = await import("@capacitor/app");
      const handle = await App.addListener("appStateChange", ({ isActive }) => {
        if (shouldRenewOnState(true, isActive)) void renewAppSession();
      });
      remove = () => {
        void handle.remove();
      };
    })();

    return () => {
      cancelled = true;
      remove?.();
    };
  }, []);

  return null;
}
```

The root layout is a server component, so it always mounts this client component. The dynamic `isNativePlatform()` check is what keeps the website from calling `renewAppSession`.

In `src/app/layout.tsx`, import `NativeSession` and render it as the first child of `<body>`:

```tsx
import { NativeSession } from "@/components/NativeSession";
```

```tsx
<body className="min-h-full">
  <NativeSession />
  <LangProvider lang={lang}>
```

- [ ] **Step 5: Install the web-side Capacitor packages**

The Next client bundle calls the bridge. The iOS project lives in `mobile/` and is not installed here.

Run from the repo root:

```bash
npm install @capacitor/core@9.2.0 @capacitor/app@9.0.2 @capacitor-community/speech-recognition@9.0.0 @capacitor-community/text-to-speech@9.0.0
```

Expected: `package.json` and `package-lock.json` list those four versions.

- [ ] **Step 6: Run the test to verify it passes**

Run: `npx tsx --test src/lib/nativeSession.test.ts src/lib/sessionLifetime.test.ts`

Expected: both files pass.

- [ ] **Step 7: Commit**

```bash
git add src/lib/nativeSession.ts src/lib/nativeSession.test.ts src/server/actions/session.ts src/components/NativeSession.tsx src/app/layout.tsx package.json package-lock.json
git commit -m "$(cat <<'EOF'
Renew the native app session on launch and resume.

EOF
)"
```

---

### Task 3: iOS speech adapter

**Files:**
- Create: `src/lib/nativeSpeech.ts`
- Create: `src/lib/nativeSpeech.test.ts`

**Interfaces:**
- Consumes: nothing at runtime. Tests pass fake plugins.
- Produces: `createNativeSpeech(plugins)` returning:

```ts
type SpeechLang = "fa" | "en";
type SpeechErrorReason = "permission" | "unavailable" | "failed";

type NativeSpeech = {
  available: () => Promise<boolean>;
  listen: (
    lang: SpeechLang,
    onPartial: (text: string) => void,
    onError: (reason: SpeechErrorReason) => void,
  ) => Promise<boolean>;
  stopListening: () => Promise<void>;
  speak: (text: string, lang: SpeechLang) => Promise<"spoken" | "no-voice">;
  stopSpeaking: () => Promise<void>;
};
```

`listen` resolves `true` only after recognition has started. `available` is `false` when recognition is missing or neither `fa-IR` nor `en-US` is a supported speaking language. `loadNativeSpeech()` wraps the real Capacitor plugins.

- [ ] **Step 1: Write the failing test**

Create `src/lib/nativeSpeech.test.ts`:

```ts
import assert from "node:assert/strict";
import test from "node:test";
import { createNativeSpeech, speechLocale, type SpeechPlugin, type TtsPlugin } from "./nativeSpeech";

function plugins(overrides?: {
  speech?: Partial<SpeechPlugin>;
  tts?: Partial<TtsPlugin>;
}) {
  const calls: { start?: { language: string; partialResults: boolean; popup: boolean }; spoken?: { text: string; lang: string } } = {};
  let partial: ((data: { matches: string[] }) => void) | null = null;
  const speech: SpeechPlugin = {
    available: async () => ({ available: true }),
    checkPermissions: async () => ({ speechRecognition: "granted" }),
    requestPermissions: async () => ({ speechRecognition: "granted" }),
    start: async (opts) => {
      calls.start = opts;
      return {};
    },
    stop: async () => {},
    addListener: async (_event, cb) => {
      partial = cb;
      return { remove: async () => {} };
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
  return { speech, tts, calls, emit: (text: string) => partial?.({ matches: [text] }) };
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
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx tsx --test src/lib/nativeSpeech.test.ts`

Expected: FAIL. The module `./nativeSpeech` cannot be found.

- [ ] **Step 3: Write the adapter**

Create `src/lib/nativeSpeech.ts`:

```ts
export type SpeechLang = "fa" | "en";
export type SpeechErrorReason = "permission" | "unavailable" | "failed";
export type SpeakResult = "spoken" | "no-voice";

export type SpeechPlugin = {
  available: () => Promise<{ available: boolean }>;
  checkPermissions: () => Promise<{ speechRecognition: string }>;
  requestPermissions: () => Promise<{ speechRecognition: string }>;
  start: (opts: { language: string; partialResults: boolean; popup: boolean }) => Promise<{ matches?: string[] }>;
  stop: () => Promise<void>;
  addListener: (
    event: "partialResults",
    cb: (data: { matches: string[] }) => void,
  ) => Promise<{ remove: () => Promise<void> | void }>;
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

  async function stopListening() {
    generation += 1;
    const handle = partial;
    partial = null;
    if (handle) await handle.remove();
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
      partial = await plugins.speech.addListener("partialResults", (data) => {
        if (gen !== generation) return;
        const text = (data.matches?.[0] ?? "").trim();
        if (text) onPartial(text);
      });
      try {
        await plugins.speech.start({
          language: speechLocale(lang),
          partialResults: true,
          popup: false,
        });
        return true;
      } catch {
        onError("failed");
        return false;
      }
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
```

In `listen`, call `stopListening()` before reading `generation`. The listener stores that value and ignores results after a later stop increments it.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx tsx --test src/lib/nativeSpeech.test.ts`

Expected: 8 tests pass.

The “partial after stopListening” test fails if `listen` captures `generation` before calling `stopListening()`. Fix the order and rerun until all 8 pass.

- [ ] **Step 5: Commit**

```bash
git add src/lib/nativeSpeech.ts src/lib/nativeSpeech.test.ts
git commit -m "$(cat <<'EOF'
Add an iOS speech adapter for the assistant.

EOF
)"
```

---

### Task 4: Use iOS speech inside the assistant

**Files:**
- Modify: `src/components/screens/AssistantView.tsx`

**Interfaces:**
- Consumes: `loadNativeSpeech()`, `NativeSpeech`, `speechLocale` is not required here (`sttLocale` already maps `fa` / `en`)
- Produces: no new exports. Inside the native app, voice mode calls the adapter. In a browser, the Web Speech path is unchanged.

- [ ] **Step 1: Add the native engine ref**

In `src/components/screens/AssistantView.tsx`, import:

```tsx
import { loadNativeSpeech, type NativeSpeech } from "@/lib/nativeSpeech";
```

Inside `AssistantView`, next to the other refs, add:

```tsx
const nativeRef = useRef<NativeSpeech | null>(null);
const [nativeOn, setNativeOn] = useState(false);
```

Add this effect after the existing voice-warming effect:

```tsx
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
}, [t]);
```

Derive:

```tsx
const voiceReady = sttOk || nativeOn;
const speakReady = ttsOk || nativeOn;
```

- [ ] **Step 2: Route speaking and stopping through the adapter**

Replace `stopSpeech` with:

```tsx
function stopSpeech() {
  speakGen.current += 1;
  if (nativeRef.current) void nativeRef.current.stopSpeaking();
  if (ttsSupported()) window.speechSynthesis.cancel();
}
```

In the unmount cleanup effect, after `speakGen.current += 1`, add:

```tsx
if (nativeRef.current) void nativeRef.current.stopSpeaking();
```

At the start of `speakReply`, after `const gen = ++speakGen.current` and the recognition abort already there, insert this branch before the `if (!ttsOk || modeRef.current !== "voice")` check:

```tsx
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
```

Leave the existing browser `speakChunk` path below that branch.

- [ ] **Step 3: Route listening through the adapter**

In `startListening`, change the guard from `if (!configured || !sttOk || askLock.current) return;` to:

```tsx
if (!configured || (!sttOk && !nativeRef.current) || askLock.current) return;
```

Immediately after the transcript-reset block (the `if (!opts?.preserve)` / `else if` that sets `sttLangRef`) and after `shouldSendOnEnd.current = true; switchingStt.current = false;`, add:

```tsx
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
        results: Object.assign([{ 0: { transcript: text }, isFinal: true, length: 1 }], { length: 1 }),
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
  });
  return;
}
```

Move the existing `onspeechstart`, `onspeechend`, `onresult`, `onerror`, and `onend` assignments into a function declared above `startListening`:

```tsx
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
      switchingStt.current = true;
      shouldSendOnEnd.current = false;
      clearSilenceTimer();
      setMicLang(heardLang);
      recognition.stop();
      window.setTimeout(() => {
        if (!sessionRef.current || askLock.current) return;
        startListening({ preserve: true, lang: heardLang });
      }, 60);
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
```

Delete the old inline `onspeechstart`, `onspeechend`, `onresult`, `onerror`, and `onend` assignments from `startListening`. After the native `return`, the browser path is:

```tsx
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
} catch {
  setPhase("idle");
  setError(t("assistantVoiceError"));
}
```

`stopSpeech()`, the transcript reset, and `shouldSendOnEnd = true` already ran before the native branch. Do not repeat them in this tail.

Native errors call `endSession()` and `setMode("text")`, so the mic does not reopen. A missing speaking voice sets `ttsNote` and leaves the reply in the transcript.

- [ ] **Step 4: Let the voice controls follow the native engine**

In the voice-mode JSX:

- Orb button `disabled={phase === "thinking" || (!sttOk && phase === "idle")}` becomes `disabled={phase === "thinking" || (!voiceReady && phase === "idle")}`.
- Idle hint `sttOk ? t("assistantHelloBody") : t("assistantNoMic")` becomes `voiceReady ? t("assistantHelloBody") : t("assistantNoMic")`.
- Start button `disabled={!sttOk}` becomes `disabled={!voiceReady}`.
- `{!ttsOk ? <p ...>{t("assistantNoTts")}</p> : null}` becomes `{!speakReady ? <p className="basis-full text-center text-xs text-muted">{t("assistantNoTts")}</p> : null}`.

- [ ] **Step 5: Typecheck**

Run: `npx tsc --noEmit --pretty false`

Expected: no errors in `AssistantView.tsx` or `nativeSpeech.ts`.

- [ ] **Step 6: Commit**

```bash
git add src/components/screens/AssistantView.tsx
git commit -m "$(cat <<'EOF'
Use iOS speech for the assistant inside the app.

EOF
)"
```

---

### Task 5: Capacitor iOS shell

**Files:**
- Create: `mobile/package.json`
- Create: `mobile/tsconfig.json`
- Create: `mobile/capacitor.config.ts`
- Create: `mobile/errorPage.mjs`
- Create: `mobile/errorPage.test.mjs`
- Create: `mobile/write-shell-pages.mjs`
- Create: `mobile/ios/**` via Capacitor, then edit `mobile/ios/App/App/Info.plist`
- Modify: `.gitignore`
- Modify: `README.md`

**Interfaces:**
- Consumes: the Next dev server on port 3000
- Produces: an iOS app `app.mafiabazi.mobile` named MafiaTeam. `errorPageHtml(serverUrl: string): string`. Retry navigates to that exact URL.

- [ ] **Step 1: Write the failing error-page test**

Create `mobile/errorPage.test.mjs`:

```js
import assert from "node:assert/strict";
import test from "node:test";
import { errorPageHtml } from "./errorPage.mjs";

test("retry navigates to the baked server URL", () => {
  const html = errorPageHtml("http://localhost:3000");
  assert.match(html, /Can’t reach MafiaTeam/);
  assert.match(html, /window\.location\.assign\("http:\/\/localhost:3000"\)/);
});

test("rejects a non-http URL", () => {
  assert.throws(() => errorPageHtml("javascript:alert(1)"), /http or https/);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --test mobile/errorPage.test.mjs`

Expected: FAIL. `mobile/errorPage.mjs` cannot be found.

- [ ] **Step 3: Write the page generator**

Create `mobile/errorPage.mjs`:

```js
export function errorPageHtml(serverUrl) {
  if (!/^https?:\/\//.test(serverUrl)) {
    throw new Error("server URL must be http or https");
  }
  const target = JSON.stringify(serverUrl);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>MafiaTeam</title>
  <style>
    body { font-family: -apple-system, sans-serif; background: #0e1420; color: #f4f1ea; margin: 0; min-height: 100vh; display: grid; place-items: center; }
    main { text-align: center; padding: 24px; max-width: 22rem; }
    button { margin-top: 16px; font: inherit; padding: 12px 18px; border: 0; border-radius: 999px; background: #f4f1ea; color: #0e1420; }
  </style>
</head>
<body>
  <main>
    <h1>Can’t reach MafiaTeam</h1>
    <p>The app couldn’t load the server.</p>
    <button type="button" id="retry">Retry</button>
  </main>
  <script>
    document.getElementById("retry").addEventListener("click", function () {
      window.location.assign(${target});
    });
  </script>
</body>
</html>
`;
}

export function indexPageHtml() {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><title>MafiaTeam</title></head>
<body><p>MafiaTeam</p></body>
</html>
`;
}
```

Create `mobile/write-shell-pages.mjs`:

```js
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { errorPageHtml, indexPageHtml } from "./errorPage.mjs";

const root = dirname(fileURLToPath(import.meta.url));
const www = join(root, "www");
const serverUrl = process.env.CAP_SERVER_URL || "https://mafiabazi.fly.dev";
mkdirSync(www, { recursive: true });
writeFileSync(join(www, "error.html"), errorPageHtml(serverUrl));
writeFileSync(join(www, "index.html"), indexPageHtml());
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --test mobile/errorPage.test.mjs`

Expected: 2 tests pass.

- [ ] **Step 5: Create the Capacitor project**

Create `mobile/package.json`:

```json
{
  "name": "mafiabazi-mobile",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "pages": "node write-shell-pages.mjs",
    "sync": "node write-shell-pages.mjs && cap sync ios",
    "ios": "node write-shell-pages.mjs && cap sync ios && cap run ios --target \"iPhone 17\""
  },
  "dependencies": {
    "@capacitor-community/speech-recognition": "9.0.0",
    "@capacitor-community/text-to-speech": "9.0.0",
    "@capacitor/app": "9.0.2",
    "@capacitor/core": "9.2.0",
    "@capacitor/ios": "9.2.0"
  },
  "devDependencies": {
    "@capacitor/cli": "9.2.0",
    "typescript": "^5"
  }
}
```

Create `mobile/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "skipLibCheck": true
  },
  "files": ["capacitor.config.ts"]
}
```

Create `mobile/capacitor.config.ts`:

```ts
import type { CapacitorConfig } from "@capacitor/cli";

const serverUrl = process.env.CAP_SERVER_URL || "https://mafiabazi.fly.dev";

const config: CapacitorConfig = {
  appId: "app.mafiabazi.mobile",
  appName: "MafiaTeam",
  webDir: "www",
  server: {
    url: serverUrl,
    cleartext: true,
    errorPath: "error.html",
  },
};

export default config;
```

Append to the repo `.gitignore`:

```
# Capacitor shell dependencies
/mobile/node_modules
```

From `mobile/`:

```bash
npm install
CAP_SERVER_URL=http://localhost:3000 npm run pages
npx cap add ios
```

Expected: `mobile/www/error.html` contains `http://localhost:3000`, and `mobile/ios/App/App.xcodeproj` exists.

- [ ] **Step 6: Set the permission strings**

In `mobile/ios/App/App/Info.plist`, inside the top-level `<dict>`, add:

```xml
<key>NSMicrophoneUsageDescription</key>
<string>MafiaTeam uses the microphone so the assistant can hear the player.</string>
<key>NSSpeechRecognitionUsageDescription</key>
<string>MafiaTeam uses speech recognition so the assistant can turn speech into text.</string>
```

If `cap add` already wrote those keys, replace their string values with these two sentences.

- [ ] **Step 7: Document the simulator loop**

In `README.md`, after the “Run” section, add:

```md
## iOS simulator

The iOS app loads the Next server. Start the site first:

```bash
npm run dev
```

In another terminal, with the iPhone 17 simulator booted:

```bash
cd mobile
CAP_SERVER_URL=http://localhost:3000 npm run ios
```

`CAP_SERVER_URL` is baked in at sync time. Omit it to point a release build at `https://mafiabazi.fly.dev`.
```

- [ ] **Step 8: Commit**

Do not commit `mobile/node_modules`, `mobile/ios/App/build`, or `mobile/ios/DerivedData`. Do commit the generated `mobile/ios` project, including the plist edit and Capacitor’s own `ios/.gitignore`.

```bash
git add .gitignore README.md mobile/package.json mobile/package-lock.json mobile/tsconfig.json mobile/capacitor.config.ts mobile/errorPage.mjs mobile/errorPage.test.mjs mobile/write-shell-pages.mjs mobile/www mobile/ios
git commit -m "$(cat <<'EOF'
Add an iOS shell that loads the MafiaTeam server.

EOF
)"
```

---

### Task 6: Simulator acceptance

**Files:**
- None, unless a step fails and a code fix is required.

**Interfaces:**
- Consumes: the booted iPhone 17 simulator (iOS 26.5), seeded login `host` / `ChangeMe123`, dev server on port 3000.

- [ ] **Step 1: Boot the simulator and the site**

```bash
xcrun simctl boot "iPhone 17" || true
open -a Simulator
npm run dev
```

Expected: Next is listening on port 3000. `xcrun simctl list devices` shows `iPhone 17` as `Booted`.

- [ ] **Step 2: Install the shell against localhost**

From `mobile/`:

```bash
CAP_SERVER_URL=http://localhost:3000 npm run ios
```

Expected: the MafiaTeam login screen appears in the simulator. This is the website, not the local `www/index.html` placeholder.

- [ ] **Step 3: Prove the session survives a relaunch**

Sign in as `host` / `ChangeMe123`. Confirm the dashboard loads. Stop the app from the simulator (swipe it away), then tap MafiaTeam again.

Expected: the dashboard loads without the login form.

- [ ] **Step 4: Prove text mode reaches the server**

Open the assistant. Switch to text. Send a short question.

Expected: a reply renders on screen. If the assistant is not configured, the existing offline message renders. Either result means the web view reached the server action.

- [ ] **Step 5: Prove an English voice turn**

Switch to voice and tap start. Accept the microphone and speech-recognition prompts. Say an English sentence, then pause.

Expected: the transcript appears, a reply appears, iOS speaks the reply, and the mic returns to listening.

- [ ] **Step 6: Prove a missing Persian voice does not trap the player**

If the simulator has no Persian recognizer or Persian speaking voice, trigger a Persian voice turn (speak Persian, or tap a Persian suggestion).

Expected: the reply stays on screen. The assistant shows `assistantVoiceError` or `assistantNoFaVoice` and ends on text mode. The mic does not reopen in a loop.

If the simulator does have Persian speech, the same turn listens, answers, and speaks Persian. That is a pass.

- [ ] **Step 7: Prove the browser path is unchanged**

Open `http://localhost:3000` in desktop Chrome or Safari, sign in, and open the assistant voice mode.

Expected: the page uses the browser’s speech controls. It does not ask for the native permission strings, and it does not show “Can’t reach MafiaTeam”.

- [ ] **Step 8: Prove the unreachable-server page**

Stop `npm run dev`. Force-quit the app and open it again.

Expected: the shell shows “Can’t reach MafiaTeam”. Start `npm run dev` again and tap Retry.

Expected: the login or dashboard loads.

- [ ] **Step 9: Commit only if this task changed code**

A passing run has no commit. If a defect required a code change, commit that change with a message that names the defect.
