/**
 * Score per decision for the AI judge. A row lists role keys in `needs` and is shown only when one of
 * those roles is in the game; rows without `needs` always apply.
 */

type Row = { cells: string[]; score: number; needs?: string[] };
type Section = { title: string; columns: string[]; rows: Row[] };

const MAFIA = ["godfather", "saul", "lecter", "matador", "mafioso"];
const INDIE = ["jack", "nostradamus", "zodiac"];

function role(needs: string | string[], label: string, list: [action: string, outcome: string, score: number][]): Row[] {
  return list.map(([action, outcome, score]) => ({ cells: [label, action, outcome], score, needs: [needs].flat() }));
}

function rows(needs: string[] | undefined, list: [first: string, second: string, third: string, score: number][]): Row[] {
  return list.map(([first, second, third, score]) => ({ cells: [first, second, third], score, needs }));
}

const SECTIONS: Section[] = [
  {
    title: "Citizen night abilities",
    columns: ["Role", "Action", "Outcome"],
    rows: [
      ...role("watson", "Dr. Watson", [
        ["Save", "Citizen successfully saved", 1],
        ["Save", "Citizen not attacked", 0],
        ["Save", "Citizen's attack independently cancelled", 0],
        ["Save", "Mafia targeted", -1],
        ["Save", "Independent targeted", -1],
      ]),
      ...role("leon", "Leon", [
        ["Shoot", "Mafia eliminated", 1],
        ["Shoot", "Godfather's vest broken", 0.5],
        ["Shoot", "Mafia protected by Dr. Lecter", 0.5],
        ["Shoot", "Citizen targeted; Leon eliminated", -2],
        ["Shoot", "Independent targeted", 0],
        ["No shot", "Preserves ammunition", 0],
      ]),
      ...role("kane", "Citizen Kane", [
        ["Coupon", "Mafia identified, Godfather included; Kane leaves the next night", 1],
        ["Coupon", "Citizen targeted", -1],
        ["Coupon", "Independent targeted", 0],
        ["No coupon", "Preserves coupon", 0],
      ]),
      ...role("detective", "Detective", [
        ["Investigation", "Mafia identified", 1],
        ["Investigation", "Godfather targeted; negative result", -0.5],
        ["Investigation", "Citizen targeted", -1],
        ["Investigation", "Independent targeted", 0],
      ]),
      ...role("constantine", "Constantine", [
        ["Revival", "Citizen returned", 1],
        ["Revival", "Mafia returned", -1],
        ["Revival", "Independent returned", -1],
        ["No revival", "Preserves ability", 0],
      ]),
      ...role("gunner", "Gunner", [
        ["Give gun", "Live round to a Citizen", 0.5],
        ["Give gun", "Live round to Mafia", -1],
        ["Give gun", "Live round to an Independent", -0.5],
        ["Give gun", "Blank round to anyone", 0],
        ["No gun", "Preserves rounds", 0],
      ]),
    ],
  },
  {
    title: "Mafia night abilities",
    columns: ["Role", "Action", "Outcome"],
    rows: [
      ...role(MAFIA, "Mafia", [
        ["Shoot", "Citizen eliminated", 0.5],
        ["Shoot", "Citizen protected by Watson", -0.5],
        ["Shoot", "Citizen's vest broken", -0.5],
        ["Shoot", "Independent eliminated", 0.5],
        ["Shoot", "Independent targeted; shot has no effect", -1],
        ["Shoot", "Mafia targeted", -1],
      ]),
      ...role("godfather", "Godfather", [
        ["Sixth Sense", "Correct role guessed", 1],
        ["Sixth Sense", "Incorrect role guessed", -0.5],
        ["Sixth Sense", "Cancelled or unused", 0],
      ]),
      ...role("saul", "Saul Goodman", [
        ["Buy", "Citizen successfully recruited", 1],
        ["Buy", "Special-role Citizen targeted", -0.5],
        ["Buy", "Independent targeted", -0.5],
        ["No buy", "Preserves ability", 0],
      ]),
      ...role("lecter", "Dr. Lecter", [
        ["Save", "Mafia successfully saved", 1],
        ["Save", "Mafia not attacked", 0],
        ["Save", "Incoming attack independently cancelled", 0],
        ["Save", "Citizen targeted, if permitted", -1],
        ["Save", "Independent targeted, if permitted", -1],
      ]),
      ...role("matador", "Matador", [
        ["Block", "Blocks a Citizen night ability", 0.5],
        ["Block", "Blocks an Independent night ability", 0.5],
        ["Block", "Targets player without a blockable night ability", 0],
      ]),
    ],
  },
  {
    title: "Independent night abilities",
    columns: ["Role", "Action", "Outcome"],
    rows: [
      ...role("zodiac", "Zodiac", [
        ["Shoot", "Citizen eliminated", 0.5],
        ["Shoot", "Mafia eliminated", 0.5],
        ["Shoot", "Independent eliminated", 0.5],
        ["Shoot", "Target protected by Watson", -0.5],
        ["Shoot", "Target's vest broken", -0.5],
        ["Shoot", "Cursed role (Dr. Watson by default) targeted; Zodiac eliminated", -1],
        ["No shot", "Abstains, if permitted", 0],
      ]),
      ...role("jack", "Jack Sparrow", [
        ["Curse", "Cursed player stays in until the curse moves", 0],
        ["Curse", "Cursed player leaves while cursed, so Jack leaves too", -1],
      ]),
      ...role("nostradamus", "Nostradamus", [
        ["Introduction-night pick", "Information only; the side he chose is not recorded", 0],
      ]),
    ],
  },
  {
    title: "Day abilities",
    columns: ["Role", "Action", "Outcome"],
    rows: [
      ...role("mayor", "Mayor", [
        ["Cancel elimination", "Citizen saved from elimination", 1],
        ["Cancel elimination", "Mafia saved from elimination", -1],
        ["Cancel elimination", "Independent saved from elimination", -1],
        ["Force elimination", "Mafia eliminated", 1],
        ["Force elimination", "Independent eliminated", 1],
        ["Force elimination", "Citizen eliminated", -1],
        ["No action", "Preserves ability", 0],
      ]),
      ...role("gunner", "Gun holder (any side)", [
        ["Day shot, live round", "Opponent eliminated", 1],
        ["Day shot, live round", "Ally eliminated", -1],
        ["Day shot, blank round", "Opponent targeted", 0.5],
        ["Day shot, blank round", "Ally targeted", -0.5],
        ["No shot", "Keeps the gun", 0],
      ]),
    ],
  },
  {
    title: "Exit cards",
    columns: ["Side", "Card", "Outcome"],
    rows: [
      ...rows(undefined, [
        ["Citizen", "Face-off", "Swaps with Mafia", 1],
      ]),
      ...rows(INDIE, [
        ["Citizen", "Face-off", "Swaps with Independent", 1],
      ]),
      ...rows(undefined, [
        ["Citizen", "Face-off", "Swaps with Citizen", 0],
        ["Mafia", "Face-off", "Swaps with Citizen, improving Mafia position", 1],
        ["Mafia", "Face-off", "Swaps with Mafia", 0],
        ["Mafia", "Face-off", "Harms Mafia position", -1],
      ]),
      ...rows(INDIE, [
        ["Independent", "Face-off", "Advances Independent objective", 1],
      ]),
      ...rows(undefined, [
        ["Any", "Face-off", "Harms own side", -1],
        ["Citizen", "Handcuffs", "Blocks Mafia night ability", 1],
      ]),
      ...rows(INDIE, [
        ["Citizen", "Handcuffs", "Blocks Independent night ability", 1],
      ]),
      ...rows(undefined, [
        ["Citizen", "Handcuffs", "Blocks Citizen night ability", -1],
        ["Mafia", "Handcuffs", "Blocks Citizen night ability", 0.5],
        ["Mafia", "Handcuffs", "Blocks Mafia night ability", -1],
      ]),
      ...rows(INDIE, [
        ["Mafia", "Handcuffs", "Blocks Independent night ability", 0.5],
        ["Independent", "Handcuffs", "Blocks Citizen or Mafia night ability", 0.5],
      ]),
      ...rows(undefined, [
        ["Any", "Handcuffs", "Targets player without a blockable night ability", 0],
        ["Any", "Silence of the Lambs", "Each opponent silenced, when the report names them", 0.5],
        ["Any", "Silence of the Lambs", "Each ally silenced, when the report names them", -0.5],
      ]),
      ...rows(["jack", "nostradamus"], [
        ["Any", "Beautiful Mind", "Correctly identifies required role", 1],
        ["Any", "Beautiful Mind", "Incorrectly identifies required role", -0.5],
      ]),
      ...rows(undefined, [
        ["Any", "Reveal role", "Announces own role", 0],
        ["Any", "Exit card", "Receives card without making a decision", 0],
      ]),
    ],
  },
  {
    title: "Passive events and other outcomes",
    columns: ["Role / Side", "Event"],
    rows: [
      { cells: ["Leon", "Vest absorbs shot"], score: 0, needs: ["leon"] },
      { cells: ["Godfather", "Vest absorbs shot"], score: 0, needs: ["godfather"] },
      { cells: ["Zodiac", "Night immunity prevents elimination"], score: 0, needs: ["zodiac"] },
      { cells: ["Jack Sparrow", "Shown at the day vote instead of leaving"], score: 0, needs: ["jack"] },
      { cells: ["Nostradamus", "Required to join Mafia by his pick"], score: 0, needs: ["nostradamus"] },
      { cells: ["Citizen Kane", "Leaves the night after identifying Mafia"], score: 0, needs: ["kane"] },
      { cells: ["Any", "Identified by an investigation"], score: 0, needs: ["detective", "kane"] },
      { cells: ["Any", "Night ability blocked by another player"], score: 0 },
      { cells: ["Any", "Eliminated by vote"], score: 0 },
      { cells: ["Any", "Eliminated at night"], score: 0 },
      { cells: ["Any", "Sent to defense and survived"], score: 0 },
      { cells: ["Any", "Exit lottery draw"], score: 0 },
      { cells: ["Any", "Revived by Constantine"], score: 0, needs: ["constantine"] },
      { cells: ["Any", "Recruited by Saul Goodman"], score: 0, needs: ["saul"] },
      { cells: ["Any", "Targeted by an exit card"], score: 0 },
      { cells: ["Any", "Survives until end of game"], score: 0 },
      { cells: ["Any", "Belongs to winning team"], score: 0 },
      { cells: ["Any", "Requests general game inquiry"], score: 0 },
      { cells: ["Any", "Undocumented or ambiguous action"], score: 0 },
    ],
  },
];

function formatScore(score: number) {
  return score > 0 ? `+${score}` : String(score);
}

/** Markdown tables for the roles in this game. */
export function scoreTables(roleKeys: Set<string>) {
  const lines: string[] = [];
  for (const section of SECTIONS) {
    const shown = section.rows.filter((row) => !row.needs || row.needs.some((key) => roleKeys.has(key)));
    if (!shown.length) continue;
    const columns = [...section.columns, "Score"];
    lines.push(`### ${section.title}`, "", `| ${columns.join(" | ")} |`, `|${" --- |".repeat(columns.length)}`);
    for (const row of shown) lines.push(`| ${[...row.cells, formatScore(row.score)].join(" | ")} |`);
    lines.push("");
  }
  return lines;
}
