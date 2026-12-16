import { Module } from "@nestjs/common";
import type { RateLimiter } from "../../auth/ports.js";
import { RATE_LIMITER } from "../../config/tokens.js";
import { rateLimitKey } from "../../lib/rate-limit.js";
import { CheckoutService, createCheckoutService } from "../checkout/checkout.api.js";
import { clearDealCache } from "../publishing/publishing.api.js";
import { CampaignsService } from "./application/campaigns.service.js";
import { PrismaCampaignsStore } from "./infrastructure/prisma-campaigns.repository.js";
import { PublicWheelController, StoreCampaignsController, StoreWheelController } from "./interface/campaigns.controllers.js";

/** Seasonal campaigns: flash deals and the prize wheel. CustomerAuthService comes from the global customers module. */
@Module({
  controllers: [StoreCampaignsController, StoreWheelController, PublicWheelController],
  providers: [
    // only for `liveStoreId` (an unpublished or suspended store is a 404), as the reviews module does
    { provide: CheckoutService, useFactory: (limiter: RateLimiter) => createCheckoutService({ limiter }), inject: [RATE_LIMITER] },
    {
      provide: CampaignsService,
      useFactory: (limiter: RateLimiter) =>
        new CampaignsService(new PrismaCampaignsStore(), { consume: (k, r) => limiter.consume(rateLimitKey("campaigns", k), r) }, clearDealCache),
      inject: [RATE_LIMITER],
    },
  ],
})
export class CampaignsModule {}
