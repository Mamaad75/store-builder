-- Plans sold as tiers (one tier, several periods) with a tagline, a list of features, a real former price and a "most popular" mark.
-- EXPAND-only: every new column has a default, so existing plans and the previous release keep working. Reversible: down.sql.
ALTER TABLE "Plan"
  ADD COLUMN "tier" VARCHAR(30) NOT NULL DEFAULT '',
  ADD COLUMN "tagline" VARCHAR(120) NOT NULL DEFAULT '',
  ADD COLUMN "features" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "compareAtToman" INTEGER,
  ADD COLUMN "highlight" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "sortOrder" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Plan"
  ADD CONSTRAINT "Plan_tier_shape" CHECK ("tier" = '' OR "tier" ~ '^[a-z][a-z0-9-]{1,29}$'),
  -- a struck-through price must be a real former price: above the current one
  ADD CONSTRAINT "Plan_compare_at_above" CHECK ("compareAtToman" IS NULL OR "compareAtToman" > "priceToman"),
  ADD CONSTRAINT "Plan_sort_order_range" CHECK ("sortOrder" BETWEEN 0 AND 999),
  ADD CONSTRAINT "Plan_features_count" CHECK (cardinality("features") <= 30);
CREATE INDEX "Plan_tier_idx" ON "Plan"("tier");
