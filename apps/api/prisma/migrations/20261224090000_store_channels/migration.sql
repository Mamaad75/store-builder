-- Sales channels (decided 2026-12-06): a store sends its products to a marketplace or shopping search engine (Torob first) only after
-- the merchant connects it. A row = connected; disconnecting deletes it. EXPAND-only: one new table. Reversible: down.sql.

CREATE TABLE "StoreChannel" (
  "id" TEXT NOT NULL,
  "storeId" TEXT NOT NULL,
  "channel" TEXT NOT NULL,
  "connectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StoreChannel_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StoreChannel_channel_check" CHECK ("channel" IN ('torob'))
);
CREATE UNIQUE INDEX "StoreChannel_storeId_channel_key" ON "StoreChannel"("storeId", "channel");
ALTER TABLE "StoreChannel" ADD CONSTRAINT "StoreChannel_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
