-- Custom domains through our own nameservers (decided 2026-12-02): the merchant points the domain's NS at ns1/ns2.<root> and the platform
-- hosts the zone. EXPAND-only: one column with a default (existing rows keep the records method), its CHECK, and one more check-problem
-- code ("ns_missing": the delegation is not visible yet). Reversible: down.sql.

ALTER TABLE "Domain" ADD COLUMN "dnsMode" TEXT NOT NULL DEFAULT 'RECORDS';
ALTER TABLE "Domain" ADD CONSTRAINT "Domain_dns_mode_check" CHECK ("dnsMode" IN ('RECORDS', 'NAMESERVERS') AND ("kind" = 'CUSTOM' OR "dnsMode" = 'RECORDS'));

ALTER TABLE "Domain" DROP CONSTRAINT "Domain_check_problem_check";
ALTER TABLE "Domain" ADD CONSTRAINT "Domain_check_problem_check" CHECK ("checkProblem" IS NULL OR "checkProblem" IN ('txt_missing', 'not_pointing', 'ns_missing', 'dns_error'));
