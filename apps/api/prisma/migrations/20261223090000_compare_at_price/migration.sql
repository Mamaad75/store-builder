-- "Price before discount" (compare-at price, decided 2026-12-03): the struck-through price shoppers see next to the current one. Optional
-- on a product without variants and on each variant. EXPAND-only: two nullable columns and their range CHECKs (the "higher than the
-- price" rule is the application's: a price link or a later price change may move the price, and the storefront then simply hides it).
-- Reversible: down.sql.

ALTER TABLE "Product" ADD COLUMN "compareAtPrice" INTEGER;
ALTER TABLE "Product" ADD CONSTRAINT "Product_compare_at_price_range" CHECK ("compareAtPrice" IS NULL OR "compareAtPrice" BETWEEN 1 AND 1000000000);

ALTER TABLE "ProductVariant" ADD COLUMN "compareAtPrice" INTEGER;
ALTER TABLE "ProductVariant" ADD CONSTRAINT "ProductVariant_compare_at_price_range" CHECK ("compareAtPrice" IS NULL OR "compareAtPrice" BETWEEN 1 AND 1000000000);
