-- Reverse of migration.sql (sales channels). Run by hand only on rollback, after the backup step in docs/runbook.md. Every store is
-- disconnected from every channel. Afterwards delete this migration's row from "_prisma_migrations".
BEGIN;
DROP TABLE IF EXISTS "StoreChannel";
COMMIT;
