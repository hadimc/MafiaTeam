-- AlterTable
ALTER TABLE "Game" ADD COLUMN "aiError" TEXT;
ALTER TABLE "Game" ADD COLUMN "aiModel" TEXT;
ALTER TABLE "Game" ADD COLUMN "aiPlayerId" TEXT;
ALTER TABLE "Game" ADD COLUMN "aiReason" TEXT;
ALTER TABLE "Game" ADD COLUMN "aiReasonFa" TEXT;
ALTER TABLE "Game" ADD COLUMN "aiRequestedAt" DATETIME;
ALTER TABLE "Game" ADD COLUMN "aiStatus" TEXT;

-- CreateTable
CREATE TABLE "AiSettings" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'default',
    "baseUrl" TEXT NOT NULL DEFAULT '',
    "model" TEXT NOT NULL DEFAULT '',
    "apiKey" TEXT NOT NULL DEFAULT '',
    "updatedAt" DATETIME NOT NULL
);
