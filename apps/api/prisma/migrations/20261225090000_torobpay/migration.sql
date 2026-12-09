-- Torob Pay (credit / installment purchase) as a third online gateway. EXPAND-only. Reversible: down.sql.

-- A cancelled credit purchase that the gateway returned to the buyer.
ALTER TYPE "PaymentStatus" ADD VALUE IF NOT EXISTS 'REFUNDED';

-- Torob Pay's payment token has no documented length: room for up to 255 characters (a safe character set, checked below).
ALTER TABLE "Payment" ALTER COLUMN "authority" TYPE VARCHAR(255);

ALTER TABLE "Order" DROP CONSTRAINT "Order_gateway_known";
ALTER TABLE "Order"
  ADD CONSTRAINT "Order_gateway_known" CHECK ("paymentGateway" IS NULL OR "paymentGateway" IN ('ZARINPAL', 'AQAYEPARDAKHT', 'TOROBPAY'));

-- Torob Pay takes 200,000 to 1,000,000,000 rial; its attempt ids are ours (24 hex: sent to it as transactionId and returned by it).
ALTER TABLE "Payment"
  DROP CONSTRAINT "Payment_authority_shape",
  DROP CONSTRAINT "Payment_provider_known",
  DROP CONSTRAINT "Payment_amount_range";
ALTER TABLE "Payment"
  ADD CONSTRAINT "Payment_provider_known" CHECK ("provider" IN ('ZARINPAL', 'AQAYEPARDAKHT', 'TOROBPAY')),
  ADD CONSTRAINT "Payment_authority_shape" CHECK (
    ("provider" = 'ZARINPAL' AND "authority" ~ '^[AS][0-9A-Za-z]{35}$')
    OR ("provider" = 'AQAYEPARDAKHT' AND "authority" ~ '^[0-9A-Za-z]{6,40}$')
    OR ("provider" = 'TOROBPAY' AND "authority" ~ '^[A-Za-z0-9._~+/=-]{6,255}$' AND "id" ~ '^[0-9a-f]{24}$')
  ),
  ADD CONSTRAINT "Payment_amount_range" CHECK (
    ("provider" = 'ZARINPAL' AND "amountRial" BETWEEN 1000 AND 1000000000)
    OR ("provider" = 'AQAYEPARDAKHT' AND "amountRial" BETWEEN 10000 AND 4000000000)
    OR ("provider" = 'TOROBPAY' AND "amountRial" BETWEEN 200000 AND 1000000000)
  );
