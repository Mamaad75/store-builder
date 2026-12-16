-- Reverses 20261230090000_campaigns. Wheel prize codes are deleted first (they cannot exist without their binding).
DELETE FROM "Discount" WHERE "source" = 'WHEEL';
DROP TABLE IF EXISTS "WheelSpin";
DROP TABLE IF EXISTS "SpinWheel";
DROP TABLE IF EXISTS "CampaignItem";
DROP TABLE IF EXISTS "Campaign";
ALTER TABLE "Discount" DROP CONSTRAINT IF EXISTS "Discount_wheel_bound";
ALTER TABLE "Discount" DROP CONSTRAINT IF EXISTS "Discount_storeId_customerId_fkey";
DROP INDEX IF EXISTS "Discount_storeId_customerId_idx";
ALTER TABLE "Discount" DROP COLUMN IF EXISTS "customerId";
ALTER TABLE "Discount" DROP COLUMN IF EXISTS "source";
DROP TYPE IF EXISTS "CampaignOccasion";
DROP TYPE IF EXISTS "DiscountSource";
