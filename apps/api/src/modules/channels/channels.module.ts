import { Module } from "@nestjs/common";
import { StoreHosts } from "../domains/domains.api.js";
import { ChannelsService } from "./application/channels.service.js";
import { createChannelsService } from "./infrastructure/compose.js";
import { ChannelsController } from "./interface/channels.controller.js";

/** Sales channels (Torob first; Emalls, Digikala, Basalam later): what the store sends its products to, by the merchant's choice. */
@Module({
  controllers: [ChannelsController],
  providers: [{ provide: ChannelsService, useFactory: (hosts: StoreHosts) => createChannelsService(hosts), inject: [StoreHosts] }],
})
export class ChannelsModule {}
