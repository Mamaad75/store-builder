import { Module } from "@nestjs/common";
import type { RateLimiter } from "../../auth/ports.js";
import type { ApiConfig } from "../../config/env.js";
import { CONFIG, PAYMENT_GATEWAY, RATE_LIMITER } from "../../config/tokens.js";
import { PlatformSettingsService } from "../platform/platform.api.js";
import { SecretService } from "../secrets/secrets.api.js";
import { OrdersService } from "./application/orders.service.js";
import { PaymentsService } from "./application/payments.service.js";
import { TransfersService } from "./application/transfers.service.js";
import { OverviewService } from "./application/overview.service.js";
import { PrismaOverviewReader } from "./infrastructure/prisma-overview.reader.js";
import { SetupService } from "./application/setup.service.js";
import { AttentionService } from "./application/attention.service.js";
import { PrismaAttentionReader } from "./infrastructure/prisma-attention.reader.js";
import { PrismaSetupReader } from "./infrastructure/prisma-setup.reader.js";
import type { PaymentGateway } from "./application/ports.js";
import { StoreHosts } from "../domains/domains.api.js";
import { createOrdersService, createPaymentsService, createTransfersService } from "./infrastructure/compose.js";
import { CustomerOrdersController, StoreOverviewController, StoreSetupController, StoreAttentionController, PaymentsController, PublicOrdersController, StoreBankCardsController, StorePaymentSettingsController, StoreOrdersController } from "./interface/orders.controllers.js";

@Module({
  controllers: [PublicOrdersController, CustomerOrdersController, StoreOrdersController, PaymentsController, StorePaymentSettingsController, StoreBankCardsController, StoreOverviewController, StoreSetupController, StoreAttentionController],
  providers: [
    {
      provide: PaymentsService,
      useFactory: (config: ApiConfig, limiter: RateLimiter, settings: PlatformSettingsService, secrets: SecretService, gateway: PaymentGateway | Record<string, PaymentGateway> | null, hosts: StoreHosts) =>
        createPaymentsService({
          authSecret: config.authSecret,
          appEnv: config.appEnv,
          limiter,
          sources: { paymentSettings: async () => (await settings.settings()).payment, reveal: (storeId, name) => (secrets.configured ? secrets.reveal(storeId, name) : Promise.resolve(null)), secretsReady: () => secrets.configured },
          // The gateway returns to the store's canonical host: its verified custom domain (the one registered at the gateway), else its subdomain.
          storeOrigin: (label) => hosts.canonicalOrigin(label),
          gateway,
          devBaseUrl: config.zarinpalDevBaseUrl,
          devAqayeBaseUrl: config.aqayepardakhtDevBaseUrl,
        }),
      inject: [CONFIG, RATE_LIMITER, PlatformSettingsService, SecretService, PAYMENT_GATEWAY, StoreHosts],
    },
    { provide: OverviewService, useFactory: () => new OverviewService(new PrismaOverviewReader()) },
    { provide: AttentionService, useFactory: () => new AttentionService(new PrismaAttentionReader()) },
    { provide: SetupService, useFactory: (p: PaymentsService, t: TransfersService) => new SetupService(new PrismaSetupReader(), p, t), inject: [PaymentsService, TransfersService] },
    { provide: TransfersService, useFactory: (limiter: RateLimiter) => createTransfersService({ limiter }), inject: [RATE_LIMITER] },
    {
      provide: OrdersService,
      useFactory: (config: ApiConfig, limiter: RateLimiter, payments: PaymentsService, transfers: TransfersService, settings: PlatformSettingsService) =>
        createOrdersService({ authSecret: config.authSecret, limiter, payments, transfers, pilot: async () => (await settings.settings()).pilot }),
      inject: [CONFIG, RATE_LIMITER, PaymentsService, TransfersService, PlatformSettingsService],
    },
  ],
})
export class OrdersModule {}
