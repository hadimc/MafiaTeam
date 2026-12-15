import { prisma } from "./db";
import {
  EXIT_CARDS,
  HOUSE_RULES,
  SCENARIO_PRESETS,
  defaultConfig,
  playerCount,
  roleCreates,
} from "./catalog";

/** Clone the platform default scenario pack + house rules into a Group. */
export async function seedGroupDefaults(groupId: string) {
  for (const preset of SCENARIO_PRESETS) {
    const players = playerCount(preset.roles);
    await prisma.scenario.create({
      data: {
        groupId,
        name: preset.name,
        nameEn: preset.nameEn,
        description: preset.notes,
        descriptionEn: preset.notesEn,
        attendeeCount: preset.attendeeCount,
        narratorCount: preset.narratorCount,
        supportedPlayerCount: players,
        configuration: JSON.stringify(defaultConfig(preset.roles)),
        roles: { create: roleCreates(preset.roles) },
        exitCards: {
          create: EXIT_CARDS.map(([key, name, nameEn, description, descriptionEn]) => ({
            key,
            name,
            nameEn,
            description,
            descriptionEn,
          })),
        },
      },
    });
  }

  await prisma.houseRule.createMany({
    data: HOUSE_RULES.map((rule, i) => ({
      groupId,
      title: rule.title,
      titleEn: rule.titleEn,
      body: rule.body,
      bodyEn: rule.bodyEn,
      sortOrder: i + 1,
    })),
  });

  await prisma.aiSettings.upsert({
    where: { groupId },
    create: { groupId, baseUrl: "", model: "", apiKey: "" },
    update: {},
  });
}
