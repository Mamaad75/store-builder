import { Controller, Get, HttpCode, Inject, Param, Post, UseGuards } from "@nestjs/common";
import { SessionGuard } from "../../../auth/session.guard.js";
import { Audit, RequirePermission, StoreAccess, StoreAccessGuard, type StoreAccessContext } from "../../access/access.api.js";
import { ChannelsService } from "../application/channels.service.js";

/** The store's sales channels (Torob first). Seeing them: store.view; connecting and disconnecting: store.settings, audited. */
@Controller("stores/:storeId/channels")
@UseGuards(SessionGuard, StoreAccessGuard)
export class ChannelsController {
  constructor(@Inject(ChannelsService) private readonly channels: ChannelsService) {}

  @Get()
  @RequirePermission("store.view")
  list(@StoreAccess() a: StoreAccessContext) {
    return this.channels.list(a);
  }

  @Post(":channel/connect")
  @HttpCode(200)
  @RequirePermission("store.settings")
  @Audit("channel.connected", { type: "channel", param: "channel" })
  connect(@StoreAccess() a: StoreAccessContext, @Param("channel") channel: string) {
    return this.channels.connect(a, channel);
  }

  @Post(":channel/disconnect")
  @HttpCode(200)
  @RequirePermission("store.settings")
  @Audit("channel.disconnected", { type: "channel", param: "channel" })
  disconnect(@StoreAccess() a: StoreAccessContext, @Param("channel") channel: string) {
    return this.channels.disconnect(a, channel);
  }
}
