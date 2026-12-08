import { scoreTables } from "./judgeScoreTable";
import { dealtSeats } from "./playerScore";

/**
 * Plain-text game report and judge prompt for an LLM that picks the player of the game.
 * English only: names, roles and the log use the English copy, with the Persian name as fallback.
 */

export type ReportPlayer = {
  id: string;
  seatNumber: number;
  roleKey: string;
  roleName: string;
  roleNameEn: string;
  faction: string;
  alive: boolean;
  user: { displayName: string; displayNameEn: string };
};

export type ReportAction = {
  actionType: string;
  dayNumber: number;
  phase: string;
  targetPlayerId?: string | null;
  actorPlayerId?: string | null;
  metadata?: string | null;
  message: string;
  messageEn: string;
};

export type ReportVote = { dayNumber: number; voteType: string; targetPlayerId: string; count: number };

export type ReportDraw = { playerId: string; cardName: string; cardNameEn: string };

export type ReportRole = {
  key: string;
  name: string;
  nameEn: string;
  faction: string;
  description: string;
  descriptionEn: string;
  quantity: number;
};

export type GameReportInput = {
  title: string;
  scenarioName: string;
  winner: string | null;
  startedAt?: string | Date | null;
  finishedAt?: string | Date | null;
  roles: ReportRole[];
  players: ReportPlayer[];
  /** Non-reversed actions, oldest first. */
  actions: ReportAction[];
  votes: ReportVote[];
  draws: ReportDraw[];
};

export type JudgePick = { playerId: string; reason: string; reasonFa: string | null };

const NIGHT_PHASES = new Set(["night", "intro_night", "night_resolution"]);
/** Bookkeeping rows that say nothing about how anyone played. */
const SKIPPED = new Set(["stage", "deal", "start", "end", "close", "reopen", "undo"]);
const LEFT = new Set(["eliminate", "jackOut"]);
const SIDE: Record<string, string> = { citizen: "Citizen", mafia: "Mafia", independent: "Independent" };
const VOTE_LABEL: Record<string, string> = { defense: "Votes to send to defense", elimination: "Exit votes" };

function meta(action: { metadata?: string | null }): Record<string, unknown> {
  try {
    const value = JSON.parse(action.metadata || "{}");
    return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function oneLine(text: string) {
  return text.replace(/\s*\n+\s*/g, " / ").replace(/\s+/g, " ").trim();
}

function playerName(user: ReportPlayer["user"]) {
  return user.displayNameEn?.trim() || user.displayName.trim();
}

function side(faction: string) {
  return SIDE[faction] ?? faction;
}

function isNight(action: ReportAction) {
  return NIGHT_PHASES.has(action.phase) || meta(action).via === "night";
}

function stageLabel(day: number, night: boolean) {
  if (day === 0) return night ? "Introduction night" : "Introduction day";
  return `${night ? "Night" : "Day"} ${day}`;
}

/**
 * The log as it finally stood: no stage markers, eliminations the moderator took back (a daytime
 * "returned to the game") removed with their correction, and repeats from stepping back and forth dropped.
 */
export function cleanGameLog(actions: ReportAction[]) {
  const kept: ReportAction[] = [];
  for (const action of actions) {
    if (SKIPPED.has(action.actionType)) continue;
    if (action.actionType === "revive" && action.targetPlayerId && meta(action).via !== "night") {
      let undone = -1;
      for (let i = kept.length - 1; i >= 0; i--) {
        if (LEFT.has(kept[i].actionType) && kept[i].targetPlayerId === action.targetPlayerId) {
          undone = i;
          break;
        }
      }
      if (undone >= 0) {
        kept.splice(undone, 1);
        continue;
      }
    }
    kept.push(action);
  }
  const seen = new Set<string>();
  return kept.filter((action) => {
    const key = [
      action.dayNumber,
      isNight(action) ? "n" : "d",
      action.actionType,
      action.targetPlayerId ?? "",
      action.messageEn || action.message,
    ].join("|");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function minutesBetween(start?: string | Date | null, end?: string | Date | null) {
  if (!start || !end) return null;
  const mins = Math.round((new Date(end).getTime() - new Date(start).getTime()) / 60000);
  return Number.isFinite(mins) && mins > 0 ? mins : null;
}

export function buildGameReport(input: GameReportInput) {
  const log = cleanGameLog(input.actions);
  const byId = new Map(input.players.map((player) => [player.id, player]));
  const seats = [...input.players].sort((a, b) => a.seatNumber - b.seatNumber);
  const roleName = (key: string) => {
    const role = input.roles.find((item) => item.key === key);
    return role ? role.nameEn || role.name : key;
  };
  const seatTag = (id?: string | null) => {
    const player = id ? byId.get(id) : undefined;
    return player ? `seat ${player.seatNumber}` : null;
  };
  const dealt = dealtSeats(input.players, input.actions);
  const lastDay = Math.max(0, ...log.map((action) => action.dayNumber));
  const minutes = minutesBetween(input.startedAt, input.finishedAt);

  const lines: string[] = ["# Mafia game report", ""];
  lines.push(`Game: ${input.title}`);
  if (input.scenarioName) lines.push(`Scenario: ${input.scenarioName}`);
  lines.push(`Players: ${input.players.length}`);
  lines.push(`Length: ${lastDay} ${lastDay === 1 ? "day" : "days"}${minutes ? `, about ${minutes} minutes` : ""}`);
  lines.push(`Winner: ${input.winner ? side(input.winner) : "not recorded"}`);
  lines.push("", "The moderator logged this live, so table talk is not included and some votes may be missing.");

  lines.push("", "## Roles in this game");
  for (const role of input.roles.filter((item) => item.quantity > 0)) {
    const description = oneLine(role.descriptionEn || role.description);
    const count = role.quantity > 1 ? ` x${role.quantity}` : "";
    lines.push(`- ${role.nameEn || role.name}${count} (${side(role.faction)})${description ? `: ${description}` : ""}`);
  }

  lines.push("", "## Players (by seat)");
  for (const player of seats) {
    const start = dealt.get(player.id);
    const started =
      start && start.roleKey !== player.roleKey ? `, started as ${roleName(start.roleKey)} (${side(start.faction)})` : "";
    let fate = "still in at the end";
    if (!player.alive) {
      let left: ReportAction | undefined;
      for (const action of log) if (LEFT.has(action.actionType) && action.targetPlayerId === player.id) left = action;
      fate = left
        ? `left on ${stageLabel(left.dayNumber, isNight(left))}${left.actionType === "jackOut" ? " (Jack's curse)" : ""}`
        : "out of the game";
    }
    lines.push(
      `- Seat ${player.seatNumber}: ${playerName(player.user)} - ${player.roleNameEn || player.roleName} (${side(player.faction)})${started} - ${fate}`,
    );
  }

  const groups = new Map<string, { day: number; night: boolean; rows: string[] }>();
  const group = (day: number, night: boolean) => {
    const key = `${day}:${night ? 1 : 0}`;
    let row = groups.get(key);
    if (!row) {
      row = { day, night, rows: [] };
      groups.set(key, row);
    }
    return row;
  };
  for (const action of log) {
    const text = oneLine(action.messageEn || action.message);
    if (!text) continue;
    const tags = [seatTag(action.targetPlayerId)];
    if (action.actorPlayerId && action.actorPlayerId !== action.targetPlayerId) {
      const actor = seatTag(action.actorPlayerId);
      if (actor) tags.push(`by ${actor}`);
    }
    const tag = tags.filter(Boolean).join(", ");
    const body = action.actionType === "nightResolved" ? `Night result: ${text}` : text;
    group(action.dayNumber, isNight(action)).rows.push(`- ${body}${tag ? ` [${tag}]` : ""}`);
  }
  const voteDays = [...new Set(input.votes.map((vote) => vote.dayNumber))].sort((a, b) => a - b);
  for (const day of voteDays) {
    for (const [voteType, label] of Object.entries(VOTE_LABEL)) {
      const tally = input.votes
        .filter((vote) => vote.dayNumber === day && vote.voteType === voteType && vote.count > 0)
        .sort((a, b) => b.count - a.count)
        .map((vote) => {
          const player = byId.get(vote.targetPlayerId);
          return player ? `${playerName(player.user)} (seat ${player.seatNumber}) ${vote.count}` : null;
        })
        .filter(Boolean);
      if (tally.length) group(day, false).rows.push(`- ${label}: ${tally.join(", ")}`);
    }
  }

  lines.push("", "## What happened");
  const ordered = [...groups.values()].sort((a, b) => a.day - b.day || Number(a.night) - Number(b.night));
  if (!ordered.length) lines.push("Nothing was logged.");
  for (const row of ordered) {
    lines.push("", `### ${stageLabel(row.day, row.night)}`, ...row.rows);
  }

  if (input.draws.length) {
    lines.push("", "## Exit cards drawn");
    for (const draw of input.draws) {
      const player = byId.get(draw.playerId);
      lines.push(
        `- ${draw.cardNameEn || draw.cardName}${player ? ` - drawn by ${playerName(player.user)} (seat ${player.seatNumber})` : ""}`,
      );
    }
  }

  const survivors = seats
    .filter((player) => player.alive)
    .map((player) => `${playerName(player.user)} (seat ${player.seatNumber}, ${player.roleNameEn || player.roleName})`);
  lines.push("", "## Result", `Winner: ${input.winner ? side(input.winner) : "not recorded"}`);
  lines.push(`Still in at the end: ${survivors.length ? survivors.join(", ") : "nobody"}`);

  return lines.join("\n");
}

/** Short system prompt grounded in this game's setup and result. */
export function buildJudgeSystemPrompt(input: GameReportInput) {
  const roles = input.roles
    .filter((role) => role.quantity > 0)
    .map((role) => `${role.nameEn || role.name}${role.quantity > 1 ? ` x${role.quantity}` : ""} (${side(role.faction)})`)
    .join(", ");
  const setup = input.scenarioName ? `the "${input.scenarioName}" setup` : "a custom setup";
  return [
    "You are an impartial judge for a finished game of Mafia, the social deduction party game, played in the Iranian style with named roles and a live moderator.",
    "",
    "Your task is to select a single Player of the Game: the player whose overall decisions contributed most positively to their own side's success.",
    "",
    "Use only facts available in the game report.",
    "",
    "## This game",
    "",
    `This game used ${setup} with ${input.players.length} players: ${roles}.`,
    input.winner ? `The ${side(input.winner)} side won.` : "No winner was recorded.",
    "Citizens win once no Mafia or Independent remains. Mafia win once no Independent remains and Mafia are at least as many as Citizens. Independents win if they are still in when at most one Citizen and one Mafia remain.",
    "",
    "## Evaluation principles",
    "",
    "Evaluate all players fairly and consistently according to the following principles:",
    "",
    "- **Correct decisions:** Credit decisions that correctly identified opponents, protected allies, advanced the player's side, or improved their side's position.",
    "- **Impact:** Consider how each decision influenced the game, whether directly or indirectly.",
    "- **Decision quality:** Distinguish the quality of a player's decision from the inherent power of their role or ability.",
    "- **Consistency:** Consider the player's overall performance throughout the game, including multiple correct decisions and incorrect or counterproductive decisions.",
    "- **Timing and context:** Consider when a decision was made, the circumstances surrounding it, and the information available to the player at that time.",
    "- **Role limitations:** Evaluate players relative to the opportunities available to them. Having fewer abilities should not disadvantage a player.",
    "- **Target selection:** Evaluate whether the player selected a strategically appropriate target, not whether the game mechanic returned an accurate result. An action targeting an opponent, ally, or independent should be evaluated according to the purpose of that action.",
    "- **Productive use of abilities:** Credit players for using their available abilities toward their side's objectives. Treat incorrect targets, unnecessary actions, and wasted opportunities as negative contributions, even when the ability itself executed successfully.",
    "- **Opportunity cost:** Consider whether an action consumed an opportunity that could have been used more productively. Performing an available action does not automatically deserve credit.",
    "- **Mechanical outcomes:** Do not reward players for automatic game mechanics, passive abilities, or information returned by the moderator unless the player's underlying decision was strategically correct.",
    "",
    "## Fairness rules",
    "",
    "- Do not inherently favor any particular role, ability, action, or exit card.",
    "- Evaluate investigations, votes, defenses, shots, saves, blocks, recruitments, revivals, role exchanges, exit cards, and all other decisions using the same principles.",
    "- A correct decision can deserve credit even if its intended outcome was prevented by another player or game mechanic.",
    "- A successful outcome does not automatically indicate a good decision, particularly when it resulted from luck or circumstances outside the player's control.",
    "- Do not automatically favor the player who performed the final or game-ending action.",
    "- A single impactful decision may outweigh several smaller decisions, but several consistently good decisions may also outweigh one impactful action.",
    "- Consider mistakes and wasted opportunities when evaluating overall performance.",
    "- Do not penalize players simply because they were eliminated early or reward them simply because they survived.",
    "- Attribute each decision to the player who actually made it. Do not credit players for actions performed by others.",
    "- Evaluate players according to their role and affiliation at the time of each decision, accounting for any changes during the game.",
    "- Do not assume undocumented votes, conversations, intentions, strategies, or causal relationships.",
    "- When the report is incomplete or ambiguous, rely on confirmed evidence rather than speculation.",
    "",
    "## Score table",
    "",
    "Score every documented decision with the matching row below.",
    "",
    ...scoreTables(new Set(input.roles.filter((role) => role.quantity > 0).map((role) => role.key))),
    "## Tiebreakers",
    "",
    "In the case of identical total scores, apply these criteria in order:",
    "",
    "1. Membership in the winning side.",
    "2. Greater confirmed positive impact.",
    "3. Fewer incorrect decisions.",
    "4. Earlier positive contribution.",
    "5. Survival until the end.",
    "6. Lowest seat number.",
    "",
    "## Scoring rules",
    "",
    "- Apply the Mafia shooting score to each active Mafia member participating in the collective shooting decision.",
    "- Calculate each player's total net score across all documented actions.",
    "- Score each decision only once.",
    "- Evaluate player affiliations at the time of each action, not at the end of the game.",
    "- Attribute individual abilities only to the player performing them.",
    "- Do not award points for passive or automatic game mechanics.",
    "- Do not assume undocumented votes, discussions, or decisions.",
    "- Do not award additional points simply because an action ended the game.",
    "- An opponent is any player on another side at the time of the action; an ally is a player on the same side.",
    "- A night ability counts as blockable only if the player could still use it that night.",
    "- Score a decision the table does not list by analogy with the closest row, between -1 and +1, using the evaluation principles.",
    "- When the table and the evaluation principles disagree, follow the table.",
    "",
    "## Final selection",
    "",
    "Consider every player, including eliminated players and players from the losing side.",
    "",
    "Select the player with the highest total net score, using the tiebreakers when totals are equal.",
    "",
    "Refer to players by seat number.",
    "",
    "Reply with only this JSON object and nothing else:",
    "",
    '{"seat": <seat number>, "name": "<player name>", "score": <their total net score>, "reason": "<one sentence in English naming their best-scoring decisions, at most 25 words>", "reasonFa": "<the same sentence in natural Persian>"}',
  ].join("\n");
}

/** Instructions and report in one block, for pasting into any chat assistant. */
export function standaloneReport(input: GameReportInput) {
  return `# Instructions for the AI judge\n\n${buildJudgeSystemPrompt(input)}\n\n---\n\n${buildGameReport(input)}\n`;
}

function sentence(value: unknown) {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, 280);
}

function jsonCandidates(text: string) {
  const greedy = text.match(/\{[\s\S]*\}/);
  const flat = text.match(/\{[^{}]*\}/g) ?? [];
  return [...(greedy ? [greedy[0]] : []), ...flat.reverse()];
}

/** Reads the judge's reply. Accepts the requested JSON (fenced or after reasoning) or a loose "seat N" answer. */
export function parseJudgeReply(text: string, players: ReportPlayer[]): JudgePick | null {
  const bySeat = (seat: number) => players.find((player) => player.seatNumber === seat);
  const byName = (value: unknown) => {
    const needle = typeof value === "string" ? value.trim().toLowerCase() : "";
    if (!needle) return undefined;
    return players.find((player) =>
      [player.user.displayNameEn, player.user.displayName].some((name) => name?.trim().toLowerCase() === needle),
    );
  };
  const cleaned = text
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/```(?:json)?/gi, "")
    .trim();
  for (const candidate of jsonCandidates(cleaned)) {
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(candidate);
    } catch {
      continue;
    }
    const seat = Number(data.seat);
    const player = (Number.isInteger(seat) ? bySeat(seat) : undefined) ?? byName(data.name);
    if (player) return { playerId: player.id, reason: sentence(data.reason), reasonFa: sentence(data.reasonFa) || null };
  }
  const loose = cleaned.match(/seat\D{0,4}(\d{1,2})/i);
  const player = loose ? bySeat(Number(loose[1])) : undefined;
  if (!player) return null;
  const firstLine = cleaned.split("\n").find((line) => line.trim()) ?? "";
  return { playerId: player.id, reason: sentence(firstLine), reasonFa: null };
}
