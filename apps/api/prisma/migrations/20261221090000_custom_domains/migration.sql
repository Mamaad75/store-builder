-- Custom domains (D-DOMAINS, decided 2026-11-30): a merchant's own domain, verified in DNS, becomes the store's canonical address.
-- EXPAND-only: three nullable columns on "Domain", one CHECK for CUSTOM rows, one partial unique index. Subdomain rows and their
-- triggers are untouched (the reservation triggers return early for kind <> 'SUBDOMAIN'; the identity trigger still forbids changing
-- storeId/kind/host). Reversible: down.sql.

ALTER TABLE "Domain" ADD COLUMN "verifyToken" TEXT;
ALTER TABLE "Domain" ADD COLUMN "checkedAt" TIMESTAMP(3);
ALTER TABLE "Domain" ADD COLUMN "checkProblem" TEXT;

-- Any CUSTOM row written before this migration (none in practice: there was no way to create one) gets a token and must be verified.
UPDATE "Domain" SET "verifyToken" = md5(random()::text || clock_timestamp()::text), "verifiedAt" = NULL WHERE "kind" = 'CUSTOM' AND "verifyToken" IS NULL;

-- A CUSTOM host is a lower-case ASCII (punycode) name of at most 253 characters with at least two labels, and carries its token; the
-- problem is one of the known codes. NOT VALID: enforced for every new or changed row without scanning old ones.
ALTER TABLE "Domain" ADD CONSTRAINT "Domain_custom_check" CHECK (
  "kind" <> 'CUSTOM' OR (
    "host" = lower("host") AND length("host") <= 253
    AND "host" ~ '^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$'
    AND "verifyToken" IS NOT NULL AND length("verifyToken") BETWEEN 16 AND 64
  )
) NOT VALID;
ALTER TABLE "Domain" ADD CONSTRAINT "Domain_check_problem_check" CHECK ("checkProblem" IS NULL OR "checkProblem" IN ('txt_missing', 'not_pointing', 'dns_error'));

-- One custom domain per store (the application says so first; this is the last line of defence against a race).
CREATE UNIQUE INDEX "Domain_one_custom_per_store" ON "Domain" ("storeId") WHERE "kind" = 'CUSTOM';
