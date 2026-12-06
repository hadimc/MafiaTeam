export type EndRule = "townOnly" | "mafiaParity" | "independent";

export type EndSuggestion =
  | { kind: "win"; faction: "citizen" | "mafia" | "independent"; rule: EndRule; citizen: number; mafia: number }
  | { kind: "chaos"; third: "mafia" | "independent" };

/**
 * Club end-of-game rules, checked at the start of a day. Only a suggestion: the moderator confirms.
 * Nostradamus counts as independent because the side he picks is not recorded.
 */
export function suggestEnd(players: { faction: string; alive: boolean }[]): EndSuggestion | null {
  const living = players.filter((player) => player.alive);
  if (living.length === 0) return null;
  const count = (faction: string) => living.filter((player) => player.faction === faction).length;
  const citizen = count("citizen");
  const mafia = count("mafia");
  const independent = count("independent");

  if (independent === 0) {
    if (mafia === 0) return { kind: "win", faction: "citizen", rule: "townOnly", citizen, mafia };
    if (mafia >= citizen) return { kind: "win", faction: "mafia", rule: "mafiaParity", citizen, mafia };
  }
  if (independent > 0 && mafia <= 1 && citizen <= 1) {
    return { kind: "win", faction: "independent", rule: "independent", citizen, mafia };
  }
  if (citizen === 2 && mafia + independent === 1) {
    return { kind: "chaos", third: mafia ? "mafia" : "independent" };
  }
  return null;
}
