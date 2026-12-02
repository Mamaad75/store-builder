-- Reverse of migration.sql (nameserver-hosted custom domains). Run by hand only on rollback, after the backup step in docs/runbook.md.
-- The old application cannot verify a NAMESERVERS row (it would look for a TXT record): remove those first if it must not see them,
-- together with their zones on the DNS server:
--   DELETE FROM "Domain" WHERE "kind" = 'CUSTOM' AND "dnsMode" = 'NAMESERVERS';
-- Afterwards delete this migration's row from "_prisma_migrations".
BEGIN;
UPDATE "Domain" SET "checkProblem" = 'txt_missing' WHERE "checkProblem" = 'ns_missing';
ALTER TABLE "Domain" DROP CONSTRAINT IF EXISTS "Domain_check_problem_check";
ALTER TABLE "Domain" ADD CONSTRAINT "Domain_check_problem_check" CHECK ("checkProblem" IS NULL OR "checkProblem" IN ('txt_missing', 'not_pointing', 'dns_error'));
ALTER TABLE "Domain" DROP CONSTRAINT IF EXISTS "Domain_dns_mode_check";
ALTER TABLE "Domain" DROP COLUMN IF EXISTS "dnsMode";
COMMIT;
