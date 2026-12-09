-- Reverse of migration.sql (pilot limits). Run by hand only on rollback, after the backup step in docs/runbook.md. The stored pilot limits
-- are lost (the application then uses its built-in defaults again). Afterwards delete this migration's row from "_prisma_migrations".
BEGIN;
DELETE FROM "PlatformSetting" WHERE "key" = 'pilot';
ALTER TABLE "PlatformSetting" DROP CONSTRAINT "PlatformSetting_key_known";
ALTER TABLE "PlatformSetting" ADD CONSTRAINT "PlatformSetting_key_known" CHECK ("key" IN ('sms', 'payment', 'ai', 'rates', 'registration'));
COMMIT;
