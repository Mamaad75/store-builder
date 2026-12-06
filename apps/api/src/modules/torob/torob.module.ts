import { Module } from "@nestjs/common";
import type { ApiConfig } from "../../config/env.js";
import { CONFIG } from "../../config/tokens.js";
import { StoreHosts } from "../domains/domains.api.js";
import { TorobFeedService } from "./application/torob.service.js";
import { createTorobFeedService } from "./infrastructure/compose.js";
import { TorobController } from "./interface/torob.controller.js";

/** Torob (ترب) integration: the per-store product API Torob reads (Torob-Sync Product API v3). */
@Module({
  controllers: [TorobController],
  providers: [{ provide: TorobFeedService, useFactory: (hosts: StoreHosts, c: ApiConfig) => createTorobFeedService(hosts, c.torobPublicKeyPem), inject: [StoreHosts, CONFIG] }],
})
export class TorobModule {}
