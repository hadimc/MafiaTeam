-- Rename incumbent Group id/slug from ghahar → promafiaplayers
PRAGMA foreign_keys=OFF;

UPDATE "GroupMembership" SET "groupId" = 'promafiaplayers' WHERE "groupId" = 'ghahar_group_v1';
UPDATE "Event" SET "groupId" = 'promafiaplayers' WHERE "groupId" = 'ghahar_group_v1';
UPDATE "Scenario" SET "groupId" = 'promafiaplayers' WHERE "groupId" = 'ghahar_group_v1';
UPDATE "HouseRule" SET "groupId" = 'promafiaplayers' WHERE "groupId" = 'ghahar_group_v1';
UPDATE "AiSettings" SET "id" = 'ai_promafiaplayers_v1', "groupId" = 'promafiaplayers' WHERE "groupId" = 'ghahar_group_v1';
UPDATE "Group" SET "id" = 'promafiaplayers', "slug" = 'promafiaplayers' WHERE "id" = 'ghahar_group_v1';

PRAGMA foreign_keys=ON;
