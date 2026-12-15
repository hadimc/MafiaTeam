-- Multi-Group tenancy: create Groups, backfill مافیا بازان قهار, drop User.isAdmin

PRAGMA foreign_keys=OFF;

-- Default Group (fixed id for deterministic backfill)
CREATE TABLE "Group" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT,
    CONSTRAINT "Group_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Group_slug_key" ON "Group"("slug");

CREATE TABLE "GroupMembership" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GroupMembership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "GroupMembership_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "GroupMembership_userId_groupId_key" ON "GroupMembership"("userId", "groupId");

INSERT INTO "Group" ("id", "name", "nameEn", "slug", "createdAt", "createdById")
VALUES ('ghahar_group_v1', 'مافیا بازان قهار', 'Pro Mafia Players', 'ghahar', CURRENT_TIMESTAMP, NULL);

-- User: add verification + super-admin; keep isAdmin temporarily for backfill
ALTER TABLE "User" ADD COLUMN "emailVerifiedAt" DATETIME;
ALTER TABLE "User" ADD COLUMN "isSuperAdmin" BOOLEAN NOT NULL DEFAULT 0;
UPDATE "User" SET "emailVerifiedAt" = "createdAt";

INSERT INTO "GroupMembership" ("id", "userId", "groupId", "role", "createdAt")
SELECT
  'gm_' || "id",
  "id",
  'ghahar_group_v1',
  CASE WHEN "isAdmin" = 1 THEN 'admin' ELSE 'member' END,
  CURRENT_TIMESTAMP
FROM "User";

-- Rebuild User without isAdmin
CREATE TABLE "new_User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "username" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT,
    "displayName" TEXT NOT NULL,
    "displayNameEn" TEXT NOT NULL DEFAULT '',
    "emailVerifiedAt" DATETIME,
    "isSuperAdmin" BOOLEAN NOT NULL DEFAULT 0,
    "enabled" BOOLEAN NOT NULL DEFAULT 1,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_User" ("id", "username", "email", "passwordHash", "displayName", "displayNameEn", "emailVerifiedAt", "isSuperAdmin", "enabled", "createdAt")
SELECT "id", "username", "email", "passwordHash", "displayName", "displayNameEn", "emailVerifiedAt", "isSuperAdmin", "enabled", "createdAt"
FROM "User";
DROP TABLE "User";
ALTER TABLE "new_User" RENAME TO "User";
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- Rebuild Event with groupId + composite unique slug
CREATE TABLE "new_Event" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "groupId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "location" TEXT NOT NULL,
    "locationEn" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'registration_open',
    "showHints" BOOLEAN NOT NULL DEFAULT 0,
    "scenarioId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Event_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Event_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Event_scenarioId_fkey" FOREIGN KEY ("scenarioId") REFERENCES "Scenario" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Event" ("id", "groupId", "slug", "title", "titleEn", "date", "location", "locationEn", "status", "showHints", "scenarioId", "createdById", "createdAt")
SELECT "id", 'ghahar_group_v1', "slug", "title", "titleEn", "date", "location", "locationEn", "status", "showHints", "scenarioId", "createdById", "createdAt"
FROM "Event";
DROP TABLE "Event";
ALTER TABLE "new_Event" RENAME TO "Event";
CREATE UNIQUE INDEX "Event_groupId_slug_key" ON "Event"("groupId", "slug");

-- Rebuild Scenario with groupId + composite unique nameEn
CREATE TABLE "new_Scenario" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "groupId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "descriptionEn" TEXT NOT NULL DEFAULT '',
    "attendeeCount" INTEGER NOT NULL,
    "narratorCount" INTEGER NOT NULL DEFAULT 1,
    "supportedPlayerCount" INTEGER NOT NULL,
    "configuration" TEXT NOT NULL DEFAULT '{}',
    "version" INTEGER NOT NULL DEFAULT 1,
    "active" BOOLEAN NOT NULL DEFAULT 1,
    CONSTRAINT "Scenario_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Scenario" ("id", "groupId", "name", "nameEn", "description", "descriptionEn", "attendeeCount", "narratorCount", "supportedPlayerCount", "configuration", "version", "active")
SELECT "id", 'ghahar_group_v1', "name", "nameEn", "description", "descriptionEn", "attendeeCount", "narratorCount", "supportedPlayerCount", "configuration", "version", "active"
FROM "Scenario";
DROP TABLE "Scenario";
ALTER TABLE "new_Scenario" RENAME TO "Scenario";
CREATE UNIQUE INDEX "Scenario_groupId_nameEn_key" ON "Scenario"("groupId", "nameEn");

-- Rebuild HouseRule with groupId
CREATE TABLE "new_HouseRule" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "groupId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "bodyEn" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "HouseRule_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_HouseRule" ("id", "groupId", "title", "titleEn", "body", "bodyEn", "sortOrder", "createdAt")
SELECT "id", 'ghahar_group_v1', "title", "titleEn", "body", "bodyEn", "sortOrder", "createdAt"
FROM "HouseRule";
DROP TABLE "HouseRule";
ALTER TABLE "new_HouseRule" RENAME TO "HouseRule";

-- Rebuild AiSettings: one row per group
CREATE TABLE "new_AiSettings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "groupId" TEXT NOT NULL,
    "baseUrl" TEXT NOT NULL DEFAULT '',
    "model" TEXT NOT NULL DEFAULT '',
    "apiKey" TEXT NOT NULL DEFAULT '',
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "AiSettings_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_AiSettings" ("id", "groupId", "baseUrl", "model", "apiKey", "updatedAt")
SELECT 'ai_ghahar_v1', 'ghahar_group_v1', "baseUrl", "model", "apiKey", "updatedAt"
FROM "AiSettings"
WHERE "id" = 'default';
INSERT INTO "new_AiSettings" ("id", "groupId", "baseUrl", "model", "apiKey", "updatedAt")
SELECT 'ai_ghahar_v1', 'ghahar_group_v1', '', '', '', CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "new_AiSettings" WHERE "groupId" = 'ghahar_group_v1');
DROP TABLE "AiSettings";
ALTER TABLE "new_AiSettings" RENAME TO "AiSettings";
CREATE UNIQUE INDEX "AiSettings_groupId_key" ON "AiSettings"("groupId");

-- Set Group.createdById to first admin membership user if any
UPDATE "Group"
SET "createdById" = (
  SELECT "userId" FROM "GroupMembership"
  WHERE "groupId" = 'ghahar_group_v1' AND "role" = 'admin'
  LIMIT 1
)
WHERE "id" = 'ghahar_group_v1';

PRAGMA foreign_keys=ON;
