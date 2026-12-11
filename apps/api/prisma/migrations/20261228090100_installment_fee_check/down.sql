-- Reverse of migration.sql (back to the looser CHECK of 20261227090000_torobpay_markup). Afterwards delete this migration's row from
-- "_prisma_migrations".
BEGIN;
ALTER TABLE "Order" DROP CONSTRAINT IF EXISTS "Order_installment_fee_torobpay";
ALTER TABLE "Order" ADD CONSTRAINT "Order_installment_fee_torobpay" CHECK ("installmentFee" = 0 OR "paymentGateway" = 'TOROBPAY');
COMMIT;
