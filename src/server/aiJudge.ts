import { after } from "next/server";
import { prisma } from "@/lib/db";
import {
  buildGameReport,
  buildJudgeSystemPrompt,
  parseJudgeReply,
  type GameReportInput,
  type ReportAction,
  type ReportDraw,
  type ReportPlayer,
  type ReportRole,
  type ReportVote,
} from "@/lib/aiReport";
import { displayScenarioName } from "@/lib/briefing";
import { openSecret } from "@/lib/secretBox";
import { withZodiacRoleCopy, zodiacRulesFromSnapshot } from "@/lib/zodiac";

export type AiConfig = { baseUrl: string; model: string; apiKey: string };
export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export type GameForReport = {
  scenarioSnapshot: string;
  winningFaction: string | null;
  startedAt: Date | null;
  finishedAt: Date | null;
  event: { slug: string; title: string; titleEn: string };
  players: ReportPlayer[];
  actions: ReportAction[];
  votes: ReportVote[];
  draws: ReportDraw[];
};

export function sessionSecret() {
  const value = process.env.SESSION_SECRET;
  if (!value) throw new Error("SESSION_SECRET is not set");
  return value;
}

export function loadAiSettings(groupId: string) {
  return prisma.aiSettings.findUnique({ where: { groupId } });
}

function openSavedKey(sealed: string) {
  if (!sealed) return "";
  const opened = openSecret(sealed, sessionSecret());
  if (opened === null) throw new Error("The saved API key can't be read (the server secret changed). Enter it again.");
  return opened;
}

export async function loadAiConfig(groupId: string): Promise<AiConfig | null> {
  const row = await loadAiSettings(groupId);
  if (!row?.baseUrl || !row.model) return null;
  return { baseUrl: row.baseUrl, model: row.model, apiKey: openSavedKey(row.apiKey) };
}

function envSpeechFallback(kind: "stt" | "tts"): AiConfig | null {
  const apiKey = process.env.OPENAI_API_KEY?.trim() ?? "";
  if (!apiKey) return null;
  return {
    baseUrl: "https://api.openai.com/v1",
    apiKey,
    model:
      kind === "stt"
        ? process.env.OPENAI_TRANSCRIBE_MODEL?.trim() || "gpt-4o-mini-transcribe"
        : process.env.OPENAI_TTS_MODEL?.trim() || "gpt-4o-mini-tts",
  };
}

/** Group STT/TTS settings, or the server OpenAI env defaults when those fields are blank. */
export async function loadSpeechConfig(groupId: string): Promise<{ stt: AiConfig | null; tts: AiConfig | null }> {
  const row = await loadAiSettings(groupId);
  const stt =
    row?.sttBaseUrl && row.sttModel
      ? { baseUrl: row.sttBaseUrl, model: row.sttModel, apiKey: openSavedKey(row.sttApiKey) }
      : envSpeechFallback("stt");
  const tts =
    row?.ttsBaseUrl && row.ttsModel
      ? { baseUrl: row.ttsBaseUrl, model: row.ttsModel, apiKey: openSavedKey(row.ttsApiKey) }
      : envSpeechFallback("tts");
  return { stt, tts };
}

function oneLine(text: string) {
  return text.replace(/\s+/g, " ").trim();
}

export function errorMessage(error: unknown) {
  if (!(error instanceof Error)) return String(error).slice(0, 300);
  const cause = error.cause instanceof Error ? ` (${error.cause.message})` : "";
  return oneLine(`${error.message}${cause}`).slice(0, 300);
}

/** Same request the OpenAI SDK makes for `client.chat.completions.create(...)`. */
export async function chatCompletion(config: AiConfig, messages: ChatMessage[], timeoutMs = 120_000) {
  const response = await fetch(`${config.baseUrl.replace(/\/+$/, "")}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
    },
    body: JSON.stringify({ model: config.model, messages }),
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  const text = await response.text();
  if (!response.ok) {
    let detail = text;
    try {
      const body = JSON.parse(text) as { error?: { message?: string } | string; message?: string };
      detail = (typeof body.error === "string" ? body.error : body.error?.message) ?? body.message ?? text;
    } catch {
      // not JSON; keep the raw text
    }
    throw new Error(`HTTP ${response.status}: ${oneLine(detail).slice(0, 240) || response.statusText}`);
  }
  let data: { choices?: { message?: { content?: unknown } }[] };
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("The endpoint did not return JSON. Check that the base URL ends with /v1 or similar.");
  }
  const content = data.choices?.[0]?.message?.content;
  const reply =
    typeof content === "string"
      ? content
      : Array.isArray(content)
        ? content.map((part) => (typeof part === "string" ? part : ((part as { text?: string })?.text ?? ""))).join("")
        : "";
  if (!reply.trim()) throw new Error("The model returned an empty reply.");
  return reply;
}

export function gameReportInput(game: GameForReport): GameReportInput {
  let snapshot: { name?: string; nameEn?: string; roles?: ReportRole[] } = {};
  try {
    snapshot = JSON.parse(game.scenarioSnapshot);
  } catch {
    // report without the scenario setup
  }
  return {
    title: game.event.titleEn || game.event.title,
    scenarioName: displayScenarioName(
      { name: snapshot.name ?? "", nameEn: snapshot.nameEn ?? "" },
      game.event.slug,
      "en",
      game.event,
    ),
    winner: game.winningFaction,
    startedAt: game.startedAt,
    finishedAt: game.finishedAt,
    roles: withZodiacRoleCopy(snapshot.roles ?? [], zodiacRulesFromSnapshot(game.scenarioSnapshot)),
    players: game.players,
    actions: game.actions,
    votes: game.votes,
    draws: game.draws,
  };
}

async function loadGameForReport(gameId: string) {
  return prisma.game.findUnique({
    where: { id: gameId },
    include: {
      event: true,
      players: { include: { user: true }, orderBy: { seatNumber: "asc" } },
      actions: { where: { reversed: false }, orderBy: { createdAt: "asc" } },
      votes: true,
      draws: { orderBy: { drawnAt: "asc" } },
    },
  });
}

async function judgeGame(gameId: string, requestedAt: Date) {
  const current = { id: gameId, aiRequestedAt: requestedAt };
  let model: string | null = null;
  try {
    const game = await loadGameForReport(gameId);
    if (!game) return;
    const config = await loadAiConfig(game.event.groupId);
    if (!config) throw new Error("The AI endpoint is not set up.");
    model = config.model;
    const input = gameReportInput(game);
    const reply = await chatCompletion(config, [
      { role: "system", content: buildJudgeSystemPrompt(input) },
      { role: "user", content: buildGameReport(input) },
    ]);
    const pick = parseJudgeReply(reply, input.players);
    if (!pick) throw new Error(`No player found in the reply: ${oneLine(reply).slice(0, 200)}`);
    await prisma.game.updateMany({
      where: current,
      data: {
        aiStatus: "done",
        aiPlayerId: pick.playerId,
        aiReason: pick.reason,
        aiReasonFa: pick.reasonFa,
        aiModel: model,
        aiError: null,
      },
    });
  } catch (error) {
    console.error(`AI judge failed for game ${gameId}:`, error);
    await prisma.game
      .updateMany({ where: current, data: { aiStatus: "error", aiError: errorMessage(error), aiModel: model } })
      .catch(() => undefined);
  }
}

/**
 * Marks the game as waiting for the AI judge and calls the endpoint after the response is sent.
 * False when no endpoint is set up. Never throws, so ending a game can't fail because of it.
 */
export async function scheduleAiJudge(gameId: string) {
  try {
    const game = await prisma.game.findUnique({
      where: { id: gameId },
      select: { event: { select: { groupId: true } } },
    });
    if (!game) return false;
    const settings = await loadAiSettings(game.event.groupId);
    if (!settings?.baseUrl || !settings.model) return false;
    const requestedAt = new Date();
    await prisma.game.update({
      where: { id: gameId },
      data: {
        aiStatus: "pending",
        aiRequestedAt: requestedAt,
        aiPlayerId: null,
        aiReason: null,
        aiReasonFa: null,
        aiModel: null,
        aiError: null,
      },
    });
    after(() => judgeGame(gameId, requestedAt));
    return true;
  } catch (error) {
    console.error(`Could not schedule the AI judge for game ${gameId}:`, error);
    return false;
  }
}

/** Clears the AI pick; an answer still in flight is then ignored. */
export const AI_JUDGE_CLEARED = {
  aiStatus: null,
  aiRequestedAt: null,
  aiPlayerId: null,
  aiReason: null,
  aiReasonFa: null,
  aiModel: null,
  aiError: null,
} as const;
