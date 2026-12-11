-- Fix of 20261227090000_torobpay_markup: its CHECK let an order WITHOUT a gateway (cash on delivery, card-to-card) carry an installment
-- fee, because `"paymentGateway" = 'TOROBPAY'` is NULL (not false) when the gateway is NULL. No such order can exist (only the Torob Pay
-- path writes the fee), so this only tightens the rule. Reversible: down.sql.
ALTER TABLE "Order" DROP CONSTRAINT "Order_installment_fee_torobpay";
ALTER TABLE "Order"
  ADD CONSTRAINT "Order_installment_fee_torobpay" CHECK ("installmentFee" = 0 OR ("paymentGateway" IS NOT NULL AND "paymentGateway" = 'TOROBPAY'));
