-- Torob Pay installment price: a store-wide markup for credit purchases, added to the order as its own line. EXPAND-only (defaults keep
-- every existing row valid; the previous release never writes the new column, so its inserts stay valid). Reversible: down.sql.

-- One row per store that set an option (no row = no markup). Tenths of a percent: 0..300 = 0..30%.
CREATE TABLE "StorePaymentSetting" (
    "storeId" TEXT NOT NULL,
    "torobpayMarkupPermille" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "StorePaymentSetting_pkey" PRIMARY KEY ("storeId"),
    CONSTRAINT "StorePaymentSetting_markup_range" CHECK ("torobpayMarkupPermille" BETWEEN 0 AND 300)
);
ALTER TABLE "StorePaymentSetting" ADD CONSTRAINT "StorePaymentSetting_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The markup charged on a Torob Pay order (toman): only Torob Pay orders have one; the total includes it.
ALTER TABLE "Order" ADD COLUMN "installmentFee" BIGINT NOT NULL DEFAULT 0;
ALTER TABLE "Order" DROP CONSTRAINT "Order_money_range";
ALTER TABLE "Order"
  ADD CONSTRAINT "Order_money_range" CHECK (
    "shippingCost" >= 0 AND "codFee" >= 0 AND "subtotal" >= 0 AND "discountAmount" >= 0 AND "installmentFee" >= 0
    AND "discountAmount" <= "subtotal" + "shippingCost"
    AND "total" = "subtotal" + "shippingCost" + "codFee" + "installmentFee" - "discountAmount"),
  ADD CONSTRAINT "Order_installment_fee_torobpay" CHECK ("installmentFee" = 0 OR "paymentGateway" = 'TOROBPAY');
