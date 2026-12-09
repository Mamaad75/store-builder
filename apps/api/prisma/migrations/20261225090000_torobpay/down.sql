-- Reverse of migration.sql (Torob Pay). Run by hand only on rollback, after the backup step in docs/runbook.md. Torob Pay attempts and
-- orders must be gone first (the restored CHECKs refuse them; a Torob Pay token longer than 40 characters cannot be narrowed back).
-- REFUNDED attempts go back to PAID (the enum value itself is removed by re-creating the type). Afterwards delete this migration's row
-- from "_prisma_migrations".
BEGIN;
ALTER TABLE "Payment" DROP CONSTRAINT IF EXISTS "Payment_provider_known", DROP CONSTRAINT IF EXISTS "Payment_authority_shape", DROP CONSTRAINT IF EXISTS "Payment_amount_range";
ALTER TABLE "Payment"
  ADD CONSTRAINT "Payment_provider_known" CHECK ("provider" IN ('ZARINPAL', 'AQAYEPARDAKHT')),
  ADD CONSTRAINT "Payment_authority_shape" CHECK (
    ("provider" = 'ZARINPAL' AND "authority" ~ '^[AS][0-9A-Za-z]{35}$')
    OR ("provider" = 'AQAYEPARDAKHT' AND "authority" ~ '^[0-9A-Za-z]{6,40}$')
  ),
  ADD CONSTRAINT "Payment_amount_range" CHECK (
    ("provider" = 'ZARINPAL' AND "amountRial" BETWEEN 1000 AND 1000000000)
    OR ("provider" = 'AQAYEPARDAKHT' AND "amountRial" BETWEEN 10000 AND 4000000000)
  );
ALTER TABLE "Payment" ALTER COLUMN "authority" TYPE VARCHAR(40);
ALTER TABLE "Order" DROP CONSTRAINT IF EXISTS "Order_gateway_known";
ALTER TABLE "Order" ADD CONSTRAINT "Order_gateway_known" CHECK ("paymentGateway" IS NULL OR "paymentGateway" IN ('ZARINPAL', 'AQAYEPARDAKHT'));
-- PaymentStatus without REFUNDED. The partial unique index on status is dropped and re-made around the type change.
UPDATE "Payment" SET "status" = 'PAID' WHERE "status" = 'REFUNDED';
DROP INDEX IF EXISTS "Payment_one_paid_per_order";
ALTER TABLE "Payment" DROP CONSTRAINT IF EXISTS "Payment_paid_has_ref";
ALTER TABLE "Payment" ALTER COLUMN "status" DROP DEFAULT;
ALTER TYPE "PaymentStatus" RENAME TO "PaymentStatus_old";
CREATE TYPE "PaymentStatus" AS ENUM ('CREATED', 'VERIFYING', 'PAID', 'FAILED', 'EXPIRED', 'REFUND_REQUIRED');
ALTER TABLE "Payment" ALTER COLUMN "status" TYPE "PaymentStatus" USING "status"::text::"PaymentStatus";
ALTER TABLE "Payment" ALTER COLUMN "status" SET DEFAULT 'CREATED';
DROP TYPE "PaymentStatus_old";
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_paid_has_ref" CHECK ("status" NOT IN ('PAID', 'REFUND_REQUIRED') OR ("refId" IS NOT NULL AND "verifiedAt" IS NOT NULL));
CREATE UNIQUE INDEX "Payment_one_paid_per_order" ON "Payment"("storeId", "orderId") WHERE "status" = 'PAID';
COMMIT;
