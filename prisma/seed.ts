import bcrypt from "bcryptjs";
import { copyFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import { SCENARIO_PRESETS } from "../src/lib/catalog";
import { seedGroupDefaults } from "../src/lib/groupDefaults";
import { snapshotFromScenario } from "../src/lib/scenario";

const prisma = new PrismaClient();

type ClubUser = {
  username: string;
  displayName: string;
  displayNameEn: string;
  email?: string;
  admin?: boolean;
};

function loadClub() {
  const localPath = join(process.cwd(), "prisma/club.local.json");
  const examplePath = join(process.cwd(), "prisma/club.local.example.json");
  if (!existsSync(localPath)) {
    if (!existsSync(examplePath)) {
      throw new Error("Missing prisma/club.local.json — copy prisma/club.local.example.json");
    }
    copyFileSync(examplePath, localPath);
    console.warn("Created prisma/club.local.json from the example. Edit it; it is gitignored.");
  }
  const club = JSON.parse(readFileSync(localPath, "utf8")) as {
    password: string;
    users: ClubUser[];
  };
  if (!club.password || !club.users?.length) {
    throw new Error("prisma/club.local.json needs a password and at least one user");
  }
  return club;
}

async function main() {
  const club = loadClub();
  await prisma.exitCardDraw.deleteMany();
  await prisma.vote.deleteMany();
  await prisma.gameAction.deleteMany();
  await prisma.statusEffect.deleteMany();
  await prisma.gamePlayer.deleteMany();
  await prisma.game.deleteMany();
  await prisma.eventRegistration.deleteMany();
  await prisma.eventNarrator.deleteMany();
  await prisma.event.deleteMany();
  await prisma.role.deleteMany();
  await prisma.exitCard.deleteMany();
  await prisma.scenario.deleteMany();
  await prisma.houseRule.deleteMany();
  await prisma.aiSettings.deleteMany();
  await prisma.groupMembership.deleteMany();
  await prisma.authToken.deleteMany();
  await prisma.group.deleteMany();
  await prisma.user.deleteMany();

  const passwordHash = bcrypt.hashSync(club.password, 10);
  const now = new Date();
  const superName = process.env.SUPER_ADMIN_USERNAME?.trim().toLowerCase();
  const superEmail = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const createdUsers = [];
  for (const member of club.users) {
    const email = (member.email || `${member.username}@mafiateam.local`).trim().toLowerCase();
    const isSuperAdmin =
      Boolean(superName && member.username === superName) ||
      Boolean(superEmail && email === superEmail);
    createdUsers.push(
      await prisma.user.create({
        data: {
          username: member.username,
          email,
          displayName: member.displayName,
          displayNameEn: member.displayNameEn,
          emailVerifiedAt: now,
          isSuperAdmin,
          enabled: true,
          passwordHash,
        },
      }),
    );
  }

  const admin =
    createdUsers.find((user, i) => club.users[i]?.admin) ?? createdUsers[0];
  const members = createdUsers.filter((user) => user.id !== admin.id);

  const group = await prisma.group.create({
    data: {
      id: "promafiaplayers",
      name: "مافیا بازان قهار",
      nameEn: "Pro Mafia Players",
      slug: "promafiaplayers",
      createdById: admin.id,
    },
  });

  for (let i = 0; i < createdUsers.length; i++) {
    const user = createdUsers[i];
    const isAdmin = Boolean(club.users[i]?.admin) || user.id === admin.id;
    await prisma.groupMembership.create({
      data: {
        userId: user.id,
        groupId: group.id,
        role: isAdmin ? "admin" : "member",
      },
    });
  }

  await seedGroupDefaults(group.id);

  const scenario10 = await prisma.scenario.findFirstOrThrow({
    where: { groupId: group.id, attendeeCount: 10 },
    include: { roles: true, exitCards: true },
  });
  const scenario14 = await prisma.scenario.findFirst({
    where: { groupId: group.id, attendeeCount: 14 },
    select: { id: true },
  });

  const tenPlayers = members.slice(0, 9);
  if (tenPlayers.length === 9) {
    await seedFinishedNight({
      groupId: group.id,
      slug: "friday-mafia-jul-10",
      title: "مافیای جمعه — ۱۰ ژوئیه",
      titleEn: "Friday Mafia — July 10",
      date: new Date("2026-07-10T21:00:00"),
      location: "باشگاه",
      locationEn: "The clubhouse",
      scenario: scenario10,
      narrator: admin,
      players: tenPlayers,
      winner: "mafia",
      startedAt: new Date("2026-07-10T21:20:00"),
      finishedAt: new Date("2026-07-10T23:40:00"),
    });

    await seedFinishedNight({
      groupId: group.id,
      slug: "friday-mafia-aug-7",
      title: "مافیای جمعه — ۷ اوت",
      titleEn: "Friday Mafia — August 7",
      date: new Date("2026-08-07T21:00:00"),
      location: "باشگاه",
      locationEn: "The clubhouse",
      scenario: scenario10,
      narrator: admin,
      players: [...tenPlayers].reverse(),
      winner: "citizen",
      startedAt: new Date("2026-08-07T21:15:00"),
      finishedAt: new Date("2026-08-07T23:55:00"),
    });
  }

  const event = await prisma.event.create({
    data: {
      groupId: group.id,
      slug: "friday-mafia-aug-21",
      title: "مافیای جمعه — ۲۱ اوت",
      titleEn: "Friday Mafia — August 21",
      date: new Date("2026-08-21T21:00:00"),
      location: "باشگاه",
      locationEn: "The clubhouse",
      status: "registration_open",
      createdById: admin.id,
      scenarioId: scenario14?.id || scenario10.id,
      narrators: { create: [{ userId: admin.id }] },
    },
  });

  await prisma.eventRegistration.create({
    data: { eventId: event.id, userId: admin.id, narratorVolunteer: true },
  });

  for (const user of members.slice(0, 13)) {
    await prisma.eventRegistration.create({
      data: { eventId: event.id, userId: user.id },
    });
  }

  console.log(`Seeded Group ${group.name} (${group.slug})`);
  console.log(`Seeded ${club.users.length} club members from prisma/club.local.json`);
  console.log(`Seeded ${SCENARIO_PRESETS.length} scenarios (10–18 attendees)`);
  console.log(`Temp password: (see prisma/club.local.json)`);
  console.log(`Admin: ${admin.username}`);
  console.log("Open: /events/friday-mafia-aug-21");
}

type SeedUser = { id: string };
type SeedScenario = {
  id: string;
  name: string;
  nameEn: string;
  supportedPlayerCount: number;
  configuration: string;
  version: number;
  roles: {
    key: string;
    name: string;
    nameEn: string;
    faction: string;
    description: string;
    descriptionEn: string;
    quantity: number;
    nightOrder: number;
  }[];
  exitCards: {
    id: string;
    key: string;
    name: string;
    nameEn: string;
    description: string;
    descriptionEn: string;
  }[];
};

async function seedFinishedNight(input: {
  groupId: string;
  slug: string;
  title: string;
  titleEn: string;
  date: Date;
  location: string;
  locationEn: string;
  scenario: SeedScenario;
  narrator: SeedUser;
  players: SeedUser[];
  winner: "citizen" | "mafia" | "independent";
  startedAt: Date;
  finishedAt: Date;
}) {
  const pool = input.scenario.roles.flatMap((role) => Array.from({ length: role.quantity }, () => role));
  if (pool.length !== input.players.length) {
    throw new Error(`${input.slug}: ${pool.length} roles vs ${input.players.length} players`);
  }

  const event = await prisma.event.create({
    data: {
      groupId: input.groupId,
      slug: input.slug,
      title: input.title,
      titleEn: input.titleEn,
      date: input.date,
      location: input.location,
      locationEn: input.locationEn,
      status: "finished",
      createdById: input.narrator.id,
      scenarioId: input.scenario.id,
      narrators: { create: [{ userId: input.narrator.id }] },
    },
  });

  await prisma.eventRegistration.create({
    data: { eventId: event.id, userId: input.narrator.id, narratorVolunteer: true },
  });
  for (const player of input.players) {
    await prisma.eventRegistration.create({ data: { eventId: event.id, userId: player.id } });
  }

  const snapshot = snapshotFromScenario(input.scenario);
  await prisma.game.create({
    data: {
      eventId: event.id,
      scenarioSnapshot: JSON.stringify(snapshot),
      status: "finished",
      currentPhase: "game_over",
      currentDay: 3,
      winningFaction: input.winner,
      startedAt: input.startedAt,
      finishedAt: input.finishedAt,
      players: {
        create: input.players.map((player, i) => {
          const role = pool[i];
          return {
            userId: player.id,
            seatNumber: i + 1,
            roleKey: role.key,
            roleName: role.name,
            roleNameEn: role.nameEn,
            faction: role.faction,
            roleDescription: role.description,
            roleDescriptionEn: role.descriptionEn,
            alive: true,
          };
        }),
      },
    },
  });
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
