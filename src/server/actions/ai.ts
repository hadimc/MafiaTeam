"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireGroupAdmin } from "@/lib/auth";
import { getGameForNarrator } from "@/lib/queries";
import { openSecret, sealSecret } from "@/lib/secretBox";
import { chatCompletion, errorMessage, loadAiSettings, scheduleAiJudge, sessionSecret } from "@/server/aiJudge";

export type AiSettingsResult = { ok: true } | { error: "url" | "model" };
export type AiTestResult = { ok: true; reply: string; ms: number } | { error: string };

function isHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function formSettings(formData: FormData) {
  return {
    baseUrl: String(formData.get("baseUrl") ?? "").trim().replace(/\/+$/, ""),
    model: String(formData.get("model") ?? "").trim(),
    apiKey: String(formData.get("apiKey") ?? "").trim(),
    clearKey: formData.get("clearKey") === "on",
  };
}

/** A blank key field keeps the saved key; an empty base URL turns the AI judge off. */
export async function saveAiSettingsAction(formData: FormData): Promise<AiSettingsResult> {
  const admin = await requireGroupAdmin();
  const groupId = admin.activeGroupId!;
  const { baseUrl, model, apiKey, clearKey } = formSettings(formData);
  if (baseUrl && !isHttpUrl(baseUrl)) return { error: "url" };
  if (baseUrl && !model) return { error: "model" };
  const sealed = apiKey ? sealSecret(apiKey, sessionSecret()) : null;
  const key = sealed ? { apiKey: sealed } : clearKey ? { apiKey: "" } : {};
  await prisma.aiSettings.upsert({
    where: { groupId },
    create: { groupId, baseUrl, model, ...key },
    update: { baseUrl, model, ...key },
  });
  revalidatePath("/admin/ai");
  return { ok: true };
}

/** Sends a tiny chat request with the values in the form (saved key if the field is blank). */
export async function testAiSettingsAction(formData: FormData): Promise<AiTestResult> {
  const admin = await requireGroupAdmin();
  const groupId = admin.activeGroupId!;
  const { baseUrl, model, apiKey, clearKey } = formSettings(formData);
  if (!isHttpUrl(baseUrl)) return { error: "Enter a base URL that starts with https:// or http://." };
  if (!model) return { error: "Enter a model name." };
  let key = apiKey;
  if (!key && !clearKey) {
    const saved = (await loadAiSettings(groupId))?.apiKey;
    if (saved) {
      const opened = openSecret(saved, sessionSecret());
      if (opened === null) return { error: "The saved API key can't be read. Enter it again." };
      key = opened;
    }
  }
  const started = Date.now();
  try {
    const reply = await chatCompletion(
      { baseUrl, model, apiKey: key },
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

/** Asks the AI judge again for a finished game. Group admins only. */
export async function rerunAiJudgeAction(gameId: string) {
  const user = await requireGroupAdmin();
  const game = await getGameForNarrator(gameId, user);
  if (!game || game.status !== "finished" || !game.winningFaction) return { error: "game" as const };
  if (!(await scheduleAiJudge(gameId))) return { error: "notConfigured" as const };
  revalidatePath(`/events/${game.event.slug}/results`);
  return { ok: true as const };
}
