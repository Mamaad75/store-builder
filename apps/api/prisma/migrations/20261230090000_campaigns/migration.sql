-- Seasonal campaigns (2026-12-16): flash deals (Campaign, CampaignItem), the prize wheel (SpinWheel, WheelSpin) and wheel prize codes
-- bound to one customer (Discount.source, Discount.customerId). Additive only.

-- CreateEnum
CREATE TYPE "DiscountSource" AS ENUM ('MANUAL', 'WHEEL');

-- CreateEnum
CREATE TYPE "CampaignOccasion" AS ENUM ('YALDA', 'BLACK_FRIDAY', 'NOWRUZ', 'GENERAL');

-- AlterTable
ALTER TABLE "Discount" ADD COLUMN     "customerId" TEXT,
ADD COLUMN     "source" "DiscountSource" NOT NULL DEFAULT 'MANUAL';

-- CreateTable
CREATE TABLE "Campaign" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "title" VARCHAR(60) NOT NULL,
    "occasion" "CampaignOccasion" NOT NULL DEFAULT 'GENERAL',
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Campaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampaignItem" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "percent" INTEGER NOT NULL,

    CONSTRAINT "CampaignItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SpinWheel" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "title" VARCHAR(60) NOT NULL,
    "occasion" "CampaignOccasion" NOT NULL DEFAULT 'GENERAL',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "segments" JSONB NOT NULL,
    "codeValidDays" INTEGER NOT NULL DEFAULT 3,
    "minOrder" BIGINT,
    "maxDiscount" BIGINT,
    "round" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SpinWheel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WheelSpin" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "wheelId" TEXT NOT NULL,
    "round" INTEGER NOT NULL,
    "customerId" TEXT NOT NULL,
    "segment" INTEGER NOT NULL,
    "label" VARCHAR(24) NOT NULL,
    "prize" VARCHAR(16) NOT NULL,
    "value" INTEGER NOT NULL DEFAULT 0,
    "code" VARCHAR(32),
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WheelSpin_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Campaign_storeId_endsAt_idx" ON "Campaign"("storeId", "endsAt");

-- CreateIndex
CREATE UNIQUE INDEX "Campaign_storeId_id_key" ON "Campaign"("storeId", "id");

-- CreateIndex
CREATE INDEX "CampaignItem_storeId_productId_idx" ON "CampaignItem"("storeId", "productId");

-- CreateIndex
CREATE UNIQUE INDEX "CampaignItem_campaignId_productId_key" ON "CampaignItem"("campaignId", "productId");

-- CreateIndex
CREATE UNIQUE INDEX "SpinWheel_storeId_key" ON "SpinWheel"("storeId");

-- CreateIndex
CREATE UNIQUE INDEX "SpinWheel_storeId_id_key" ON "SpinWheel"("storeId", "id");

-- CreateIndex
CREATE INDEX "WheelSpin_storeId_createdAt_idx" ON "WheelSpin"("storeId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "WheelSpin_wheelId_round_customerId_key" ON "WheelSpin"("wheelId", "round", "customerId");

-- CreateIndex
CREATE INDEX "Discount_storeId_customerId_idx" ON "Discount"("storeId", "customerId");

-- AddForeignKey
ALTER TABLE "Discount" ADD CONSTRAINT "Discount_storeId_customerId_fkey" FOREIGN KEY ("storeId", "customerId") REFERENCES "Customer"("storeId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignItem" ADD CONSTRAINT "CampaignItem_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignItem" ADD CONSTRAINT "CampaignItem_storeId_campaignId_fkey" FOREIGN KEY ("storeId", "campaignId") REFERENCES "Campaign"("storeId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignItem" ADD CONSTRAINT "CampaignItem_storeId_productId_fkey" FOREIGN KEY ("storeId", "productId") REFERENCES "Product"("storeId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SpinWheel" ADD CONSTRAINT "SpinWheel_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WheelSpin" ADD CONSTRAINT "WheelSpin_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WheelSpin" ADD CONSTRAINT "WheelSpin_storeId_wheelId_fkey" FOREIGN KEY ("storeId", "wheelId") REFERENCES "SpinWheel"("storeId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WheelSpin" ADD CONSTRAINT "WheelSpin_storeId_customerId_fkey" FOREIGN KEY ("storeId", "customerId") REFERENCES "Customer"("storeId", "id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Rules the database keeps on its own
ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_dates" CHECK ("endsAt" > "startsAt");
ALTER TABLE "CampaignItem" ADD CONSTRAINT "CampaignItem_percent_range" CHECK ("percent" BETWEEN 1 AND 90);
ALTER TABLE "SpinWheel" ADD CONSTRAINT "SpinWheel_code_days_range" CHECK ("codeValidDays" BETWEEN 1 AND 30);
ALTER TABLE "SpinWheel" ADD CONSTRAINT "SpinWheel_round_positive" CHECK ("round" >= 1);
ALTER TABLE "SpinWheel" ADD CONSTRAINT "SpinWheel_dates" CHECK ("startsAt" IS NULL OR "endsAt" IS NULL OR "endsAt" > "startsAt");
ALTER TABLE "SpinWheel" ADD CONSTRAINT "SpinWheel_segments_array" CHECK (jsonb_typeof("segments") = 'array' AND jsonb_array_length("segments") BETWEEN 3 AND 10);
ALTER TABLE "WheelSpin" ADD CONSTRAINT "WheelSpin_prize_kind" CHECK ("prize" IN ('PERCENT', 'FIXED', 'FREE_SHIPPING', 'NONE'));
-- an empty slice has no code; every other prize has a code and an expiry
ALTER TABLE "WheelSpin" ADD CONSTRAINT "WheelSpin_code_iff_prize" CHECK ((("prize" = 'NONE') = ("code" IS NULL)) AND (("code" IS NULL) = ("expiresAt" IS NULL)));
-- a wheel prize is always bound to its winner
ALTER TABLE "Discount" ADD CONSTRAINT "Discount_wheel_bound" CHECK ("source" = 'MANUAL' OR "customerId" IS NOT NULL);
