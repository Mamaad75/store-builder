-- Reverse of migration.sql (compare-at price). Run by hand only on rollback, after the backup step in docs/runbook.md. The prices before
-- discount are lost. Afterwards delete this migration's row from "_prisma_migrations".
BEGIN;
ALTER TABLE "ProductVariant" DROP CONSTRAINT IF EXISTS "ProductVariant_compare_at_price_range";
ALTER TABLE "ProductVariant" DROP COLUMN IF EXISTS "compareAtPrice";
ALTER TABLE "Product" DROP CONSTRAINT IF EXISTS "Product_compare_at_price_range";
ALTER TABLE "Product" DROP COLUMN IF EXISTS "compareAtPrice";
COMMIT;
