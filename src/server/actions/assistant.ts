"use server";

import { requireActiveGroup } from "@/lib/auth";
import { buildAssistantSystemPrompt, detectAssistantLang } from "@/lib/assistantKnowledge";
import { listRules, loadAssistantTableContext } from "@/lib/queries";
import { chatCompletion, errorMessage, loadAiConfig, type ChatMessage } from "@/server/aiJudge";

export type AssistantTurn = { role: "user" | "assistant"; content: string };

export type AskAssistantResult =
  | { ok: true; reply: string; lang: "fa" | "en" }
  | { ok: false; error: "notConfigured" | "empty" | "tooLong" | string };

const MAX_MESSAGE = 800;
const MAX_HISTORY = 8;
const MAX_HISTORY_CHARS = 2_400;

function cleanTurn(turn: AssistantTurn): AssistantTurn | null {
  const content = String(turn.content ?? "").trim().slice(0, MAX_MESSAGE);
  if (!content) return null;
  if (turn.role !== "user" && turn.role !== "assistant") return null;
  return { role: turn.role, content };
}

/** Club rules Q&A for any signed-in member. Uses the same AI endpoint as the judge. */
export async function askAssistantAction(input: {
  message: string;
  history?: AssistantTurn[];
  /** Ignored for reply language — server always mirrors the question’s language. */
  lang?: "fa" | "en";
}): Promise<AskAssistantResult> {
  const { groupId } = await requireActiveGroup();
  const message = String(input.message ?? "").trim();
  if (!message) return { ok: false, error: "empty" };
  if (message.length > MAX_MESSAGE) return { ok: false, error: "tooLong" };

  const config = await loadAiConfig(groupId);
  if (!config) return { ok: false, error: "notConfigured" };

  // App UI FA/EN must not decide this — only the question text does.
  const lang = detectAssistantLang(message);
  const [rules, table] = await Promise.all([listRules(groupId), loadAssistantTableContext(groupId)]);
  const history = (input.history ?? [])
    .slice(-MAX_HISTORY)
    .map(cleanTurn)
    .filter((turn): turn is AssistantTurn => Boolean(turn));

  let used = 0;
  const trimmed: AssistantTurn[] = [];
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const turn = history[i]!;
    if (used + turn.content.length > MAX_HISTORY_CHARS) break;
    trimmed.unshift(turn);
    used += turn.content.length;
  }

  const languageLock =
    lang === "en"
      ? "Answer this question in English only. Do not use Persian."
      : "این سؤال را فقط به فارسیِ خودمونی جواب بده. از انگلیسی استفاده نکن مگر نام نقش‌ها.";

  const messages: ChatMessage[] = [
    { role: "system", content: buildAssistantSystemPrompt(lang, rules, table) },
    ...trimmed.map((turn) => ({ role: turn.role, content: turn.content })),
    { role: "user", content: `${languageLock}\n\n${message}` },
  ];

  try {
    const reply = await chatCompletion(config, messages, 60_000);
    return { ok: true, reply: reply.trim(), lang };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}
