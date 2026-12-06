export type Person = { displayName: string; displayNameEn: string };

export type Faction = "citizen" | "mafia" | "independent";

export type Player = {
  id: string;
  seatNumber: number;
  roleKey: string;
  roleName: string;
  roleNameEn: string;
  faction: Faction;
  alive: boolean;
  user: Person;
};

export type GameAction = {
  id: string;
  actionType: string;
  messageEn: string;
  message: string;
  dayNumber: number;
  phase: string;
  targetPlayerId: string | null;
  metadata?: string | null;
};

export type Game = {
  id: string;
  currentDay: number;
  currentPhase: string;
  status: string;
  winningFaction: string | null;
  scenarioSnapshot: string;
  event: { title: string; titleEn: string; slug: string; showHints: boolean; narrators?: { userId: string }[] };
  players: Player[];
  votes: { voteType: string; dayNumber: number; targetPlayerId: string; count: number }[];
  draws: { playerId: string; cardName: string; cardNameEn: string }[];
  actions: GameAction[];
};

export type JackOut = { jackName: string; cursedName: string };
