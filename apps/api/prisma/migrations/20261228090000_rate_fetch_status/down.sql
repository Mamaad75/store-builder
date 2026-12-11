-- Reverse of migration.sql (rate fetch status). Run by hand only on rollback. Only the record of the last fetch is lost (rates are not
-- touched). Afterwards delete this migration's row from "_prisma_migrations".
BEGIN;
DROP TABLE IF EXISTS "RateFetchStatus";
COMMIT;
