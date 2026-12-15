-- Correct English name for the incumbent Group (local DBs that already ran multi_group).
UPDATE "Group"
SET "nameEn" = 'Pro Mafia Players'
WHERE "slug" = 'ghahar';
