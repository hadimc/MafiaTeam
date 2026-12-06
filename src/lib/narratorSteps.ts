import type { NightLine, Stage } from "./stages";

export type StepKey =
  | "faceChange"
  | "nostradamus"
  | "jack"
  | "zodiac"
  | "mafiaIntro"
  | "mafia"
  | "lecter"
  | "matador"
  | "townIntro"
  | "watson"
  | "leon"
  | "kane"
  | "detective"
  | "constantine"
  | "gunner"
  | "nightEnd"
  | "nightBrief"
  | "inquiry"
  | "speak"
  | "dayShot"
  | "defenseVote"
  | "defense"
  | "elimVote"
  | "mayorVeto"
  | "lottery"
  | "exitCard"
  | "removePlayers";

const MAFIA_ROLE_STEPS: StepKey[] = ["lecter", "matador"];
const TOWN_ROLE_STEPS: StepKey[] = ["watson", "leon", "kane", "detective", "constantine", "gunner"];

/**
 * One screen per decision. Day tasks map 1:1; the night's Mafia and Citizen tasks split into one
 * step per role that is still in the script (`nightLine` not "skip").
 */
export function buildSteps({
  stage,
  tasks,
  lineFor,
  faceOffDrawn,
}: {
  stage: Stage;
  tasks: string[];
  lineFor: (roleKey: string) => NightLine;
  faceOffDrawn: boolean;
}): StepKey[] {
  if (stage.kind === "day") return tasks as StepKey[];
  const intro = stage.n === 0;
  const steps: StepKey[] = [];
  for (const task of tasks) {
    if (task === "faceChange") {
      if (faceOffDrawn) steps.push("faceChange");
    } else if (task === "mafia") {
      if (intro) steps.push("mafiaIntro");
      else steps.push("mafia", ...MAFIA_ROLE_STEPS.filter((key) => lineFor(key) !== "skip"));
    } else if (task === "town") {
      if (intro) steps.push("townIntro");
      else steps.push(...TOWN_ROLE_STEPS.filter((key) => lineFor(key) !== "skip"));
    } else {
      steps.push(task as StepKey);
    }
  }
  return steps;
}

/** Keep the narrator on the same step when the list changes under them (role leaves, live sync). */
export function resolveStepIndex(steps: StepKey[], wanted: StepKey | null, fallbackIndex: number) {
  if (steps.length === 0) return 0;
  if (wanted) {
    const index = steps.indexOf(wanted);
    if (index >= 0) return index;
  }
  return Math.min(Math.max(0, fallbackIndex), steps.length - 1);
}
