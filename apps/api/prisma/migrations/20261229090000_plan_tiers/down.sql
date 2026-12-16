-- Reverse of migration.sql (plan tiers). Run by hand only on rollback. Tiers, taglines, features, former prices and order are lost; plans,
-- prices, periods and limits stay. Afterwards delete this migration's row from "_prisma_migrations".
BEGIN;
DROP INDEX IF EXISTS "Plan_tier_idx";
ALTER TABLE "Plan"
  DROP CONSTRAINT IF EXISTS "Plan_tier_shape",
  DROP CONSTRAINT IF EXISTS "Plan_compare_at_above",
  DROP CONSTRAINT IF EXISTS "Plan_sort_order_range",
  DROP CONSTRAINT IF EXISTS "Plan_features_count",
  DROP COLUMN IF EXISTS "tier",
  DROP COLUMN IF EXISTS "tagline",
  DROP COLUMN IF EXISTS "features",
  DROP COLUMN IF EXISTS "compareAtToman",
  DROP COLUMN IF EXISTS "highlight",
  DROP COLUMN IF EXISTS "sortOrder";
COMMIT;
