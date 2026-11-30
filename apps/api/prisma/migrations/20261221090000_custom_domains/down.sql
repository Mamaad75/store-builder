-- Reverse of migration.sql (custom domains). Run by hand only on rollback, after the backup step in docs/runbook.md. Custom-domain rows
-- stay but lose their verification token; remove them first if the old application must not see them:
--   DELETE FROM "Domain" WHERE "kind" = 'CUSTOM';
-- Afterwards delete this migration's row from "_prisma_migrations".
BEGIN;
DROP INDEX IF EXISTS "Domain_one_custom_per_store";
ALTER TABLE "Domain" DROP CONSTRAINT IF EXISTS "Domain_check_problem_check";
ALTER TABLE "Domain" DROP CONSTRAINT IF EXISTS "Domain_custom_check";
ALTER TABLE "Domain" DROP COLUMN IF EXISTS "checkProblem";
ALTER TABLE "Domain" DROP COLUMN IF EXISTS "checkedAt";
ALTER TABLE "Domain" DROP COLUMN IF EXISTS "verifyToken";
COMMIT;
