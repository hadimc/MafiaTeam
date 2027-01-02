"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireGroupAdmin } from "@/lib/auth";
import { getGameForNarrator } from "@/lib/queries";
import { openSecret, sealSecret } from "@/lib/secretBox";
import { chatCompletion, errorMessage, loadAiSettings, scheduleAiJudge, sessionSecret } from "@/server/aiJudge";
import { synthesizeSpeech, transcribeAudio } from "@/server/openaiSpeech";

export type AiSettingsResult =
  | { ok: true }
  | { error: "url" | "model" | "sttUrl" | "sttModel" | "ttsUrl" | "ttsModel" };
export type AiTestResult = { ok: true; reply: string; ms: number } | { error: string };

function isHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function trimUrl(value: FormDataEntryValue | null) {
  return String(value ?? "").trim().replace(/\/+$/, "");
}

function formSettings(formData: FormData) {
  return {
    baseUrl: trimUrl(formData.get("baseUrl")),
    model: String(formData.get("model") ?? "").trim(),
    apiKey: String(formData.get("apiKey") ?? "").trim(),
    clearKey: formData.get("clearKey") === "on",
    sttBaseUrl: trimUrl(formData.get("sttBaseUrl")),
    sttModel: String(formData.get("sttModel") ?? "").trim(),
    sttApiKey: String(formData.get("sttApiKey") ?? "").trim(),
    clearSttKey: formData.get("clearSttKey") === "on",
    ttsBaseUrl: trimUrl(formData.get("ttsBaseUrl")),
    ttsModel: String(formData.get("ttsModel") ?? "").trim(),
    ttsApiKey: String(formData.get("ttsApiKey") ?? "").trim(),
    clearTtsKey: formData.get("clearTtsKey") === "on",
  };
}

function sealedUpdate(plain: string, clear: boolean) {
  if (plain) return sealSecret(plain, sessionSecret());
  if (clear) return "";
  return null;
}

function validateEndpoint(baseUrl: string, model: string, urlError: AiSettingsResult, modelError: AiSettingsResult) {
  if (baseUrl && !isHttpUrl(baseUrl)) return urlError;
  if (baseUrl && !model) return modelError;
  return null;
}

async function resolveKey(plain: string, clear: boolean, saved: string | undefined) {
  if (plain) return plain;
  if (clear || !saved) return "";
  const opened = openSecret(saved, sessionSecret());
  if (opened === null) throw new Error("The saved API key can't be read. Enter it again.");
  return opened;
}

function silentWav() {
  const pcm = Buffer.alloc(16000 * 2 * 0.4);
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(16000, 24);
  header.writeUInt32LE(32000, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return new Blob([Buffer.concat([header, pcm])], { type: "audio/wav" });
}

/** A blank key field keeps the saved key; an empty base URL turns that channel off. */
export async function saveAiSettingsAction(formData: FormData): Promise<AiSettingsResult> {
  const admin = await requireGroupAdmin();
  const groupId = admin.activeGroupId!;
  const form = formSettings(formData);
  const textError = validateEndpoint(form.baseUrl, form.model, { error: "url" }, { error: "model" });
  if (textError) return textError;
  const sttError = validateEndpoint(form.sttBaseUrl, form.sttModel, { error: "sttUrl" }, { error: "sttModel" });
  if (sttError) return sttError;
  const ttsError = validateEndpoint(form.ttsBaseUrl, form.ttsModel, { error: "ttsUrl" }, { error: "ttsModel" });
  if (ttsError) return ttsError;

  const apiKey = sealedUpdate(form.apiKey, form.clearKey);
  const sttApiKey = sealedUpdate(form.sttApiKey, form.clearSttKey);
  const ttsApiKey = sealedUpdate(form.ttsApiKey, form.clearTtsKey);
  const data = {
    baseUrl: form.baseUrl,
    model: form.model,
    sttBaseUrl: form.sttBaseUrl,
    sttModel: form.sttModel,
    ttsBaseUrl: form.ttsBaseUrl,
    ttsModel: form.ttsModel,
    ...(apiKey !== null ? { apiKey } : {}),
    ...(sttApiKey !== null ? { sttApiKey } : {}),
    ...(ttsApiKey !== null ? { ttsApiKey } : {}),
  };
  await prisma.aiSettings.upsert({
    where: { groupId },
    create: { groupId, ...data },
    update: data,
  });
  revalidatePath("/admin/ai");
  revalidatePath("/assistant");
  return { ok: true };
}

/** Sends a tiny chat request with the values in the form (saved key if the field is blank). */
export async function testAiSettingsAction(formData: FormData): Promise<AiTestResult> {
  const admin = await requireGroupAdmin();
  const groupId = admin.activeGroupId!;
  const form = formSettings(formData);
  if (!isHttpUrl(form.baseUrl)) return { error: "Enter a base URL that starts with https:// or http://." };
  if (!form.model) return { error: "Enter a model name." };
  try {
    const saved = (await loadAiSettings(groupId))?.apiKey;
    const key = await resolveKey(form.apiKey, form.clearKey, saved);
    const started = Date.now();
    const reply = await chatCompletion(
      { baseUrl: form.baseUrl, model: form.model, apiKey: key },
      [
        { role: "system", content: "You judge games of Mafia, the social deduction party game." },
        { role: "user", content: "Reply in at most eight words: are you ready to judge a game?" },
      ],
      30_000,
    );
    return { ok: true, reply: reply.replace(/\s+/g, " ").trim().slice(0, 200), ms: Date.now() - started };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function testSttSettingsAction(formData: FormData): Promise<AiTestResult> {
  const admin = await requireGroupAdmin();
  const groupId = admin.activeGroupId!;
  const form = formSettings(formData);
  if (!isHttpUrl(form.sttBaseUrl)) return { error: "Enter a speech-to-text base URL that starts with https:// or http://." };
  if (!form.sttModel) return { error: "Enter a speech-to-text model name." };
  try {
    const saved = (await loadAiSettings(groupId))?.sttApiKey;
    const key = await resolveKey(form.sttApiKey, form.clearSttKey, saved);
    const started = Date.now();
    const text = await transcribeAudio(silentWav(), { baseUrl: form.sttBaseUrl, model: form.sttModel, apiKey: key });
    return { ok: true, reply: text || "(silence)", ms: Date.now() - started };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function testTtsSettingsAction(formData: FormData): Promise<AiTestResult> {
  const admin = await requireGroupAdmin();
  const groupId = admin.activeGroupId!;
  const form = formSettings(formData);
  if (!isHttpUrl(form.ttsBaseUrl)) return { error: "Enter a text-to-speech base URL that starts with https:// or http://." };
  if (!form.ttsModel) return { error: "Enter a text-to-speech model name." };
  try {
    const saved = (await loadAiSettings(groupId))?.ttsApiKey;
    const key = await resolveKey(form.ttsApiKey, form.clearTtsKey, saved);
    const started = Date.now();
    const clip = await synthesizeSpeech("Ready.", { baseUrl: form.ttsBaseUrl, model: form.ttsModel, apiKey: key });
    return { ok: true, reply: `${clip.contentType} · ${clip.audio.byteLength} bytes`, ms: Date.now() - started };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

/** Asks the AI judge again for a finished game. Group admins only. */
export async function rerunAiJudgeAction(gameId: string) {
  const user = await requireGroupAdmin();
  const game = await getGameForNarrator(gameId, user);
  if (!game || game.status !== "finished" || !game.winningFaction) return { error: "game" as const };
  if (!(await scheduleAiJudge(gameId))) return { error: "notConfigured" as const };
  revalidatePath(`/events/${game.event.slug}/results`);
  return { ok: true as const };
}
