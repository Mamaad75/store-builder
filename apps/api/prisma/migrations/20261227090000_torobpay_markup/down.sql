-- Reverse of migration.sql (Torob Pay installment price). Run by hand only on rollback, after the backup step in docs/runbook.md. Orders
-- with an installment fee must be gone first (the restored total CHECK refuses them). Every store's markup is lost. Afterwards delete
-- this migration's row from "_prisma_migrations".
BEGIN;
ALTER TABLE "Order" DROP CONSTRAINT IF EXISTS "Order_installment_fee_torobpay";
ALTER TABLE "Order" DROP CONSTRAINT IF EXISTS "Order_money_range";
ALTER TABLE "Order"
  ADD CONSTRAINT "Order_money_range" CHECK (
    "shippingCost" >= 0 AND "codFee" >= 0 AND "subtotal" >= 0 AND "discountAmount" >= 0
    AND "discountAmount" <= "subtotal" + "shippingCost"
    AND "total" = "subtotal" + "shippingCost" + "codFee" - "discountAmount");
ALTER TABLE "Order" DROP COLUMN IF EXISTS "installmentFee";
DROP TABLE IF EXISTS "StorePaymentSetting";
COMMIT;
