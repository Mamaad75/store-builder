-- The last fetch of the gold and dollar rates from the provider (hourly job or a super admin's "fetch now"): one row, overwritten each
-- time, so the rates page can say when it last tried and why it got nothing. EXPAND-only. Reversible: down.sql.
CREATE TABLE "RateFetchStatus" (
    "id" VARCHAR(16) NOT NULL,
    "attemptedAt" TIMESTAMP(3) NOT NULL,
    "ok" BOOLEAN NOT NULL,
    "reason" VARCHAR(20),
    "trigger" VARCHAR(10) NOT NULL,
    "actorId" TEXT,
    "fetched" "RateCode"[] NOT NULL DEFAULT ARRAY[]::"RateCode"[],
    "applied" "RateCode"[] NOT NULL DEFAULT ARRAY[]::"RateCode"[],
    "held" "RateCode"[] NOT NULL DEFAULT ARRAY[]::"RateCode"[],
    "rejected" "RateCode"[] NOT NULL DEFAULT ARRAY[]::"RateCode"[],
    CONSTRAINT "RateFetchStatus_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "RateFetchStatus_single" CHECK ("id" = 'latest'),
    CONSTRAINT "RateFetchStatus_trigger" CHECK ("trigger" IN ('schedule', 'manual')),
    -- A failure has a known reason; a success has none. A manual fetch names the super admin.
    CONSTRAINT "RateFetchStatus_reason" CHECK (
      ("ok" AND "reason" IS NULL)
      OR (NOT "ok" AND "reason" IS NOT NULL AND "reason" IN ('no_key', 'network', 'http_status', 'too_large', 'bad_json', 'no_readings', 'unknown'))),
    CONSTRAINT "RateFetchStatus_actor" CHECK (("trigger" = 'manual') = ("actorId" IS NOT NULL))
);
