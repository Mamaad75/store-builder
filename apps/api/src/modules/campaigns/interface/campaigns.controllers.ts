import { Body, Controller, Get, HttpCode, Inject, Param, Post, Put, Req, Res, UnauthorizedException, UseGuards } from "@nestjs/common";
import type { Request, Response } from "express";
import type { ApiConfig } from "../../../config/env.js";
import { CONFIG } from "../../../config/tokens.js";
import { SessionGuard } from "../../../auth/session.guard.js";
import { Audit, RequirePermission, StoreAccess, StoreAccessGuard, type StoreAccessContext } from "../../access/access.api.js";
import { CheckoutService, shopperOf } from "../../checkout/checkout.api.js";
import { CustomerAuthService } from "../../customers/customers.api.js";
import { CampaignsService } from "../application/campaigns.service.js";

/** The merchant's flash deals (`discounts.manage`: owner and manager). */
@Controller("stores/:storeId/campaigns")
@UseGuards(SessionGuard, StoreAccessGuard)
export class StoreCampaignsController {
  constructor(@Inject(CampaignsService) private readonly svc: CampaignsService) {}

  @Get()
  @RequirePermission("discounts.manage")
  list(@StoreAccess() a: StoreAccessContext) {
    return this.svc.list(a);
  }

  @Post()
  @RequirePermission("discounts.manage")
  @Audit("campaign.created")
  create(@StoreAccess() a: StoreAccessContext, @Body() body: unknown) {
    return this.svc.create(a, body);
  }

  @Put(":campaignId")
  @RequirePermission("discounts.manage")
  @Audit("campaign.updated", { type: "campaign", param: "campaignId" })
  update(@StoreAccess() a: StoreAccessContext, @Param("campaignId") id: string, @Body() body: unknown) {
    return this.svc.update(a, id, body);
  }

  @Post(":campaignId/delete")
  @HttpCode(204)
  @RequirePermission("discounts.manage")
  @Audit("campaign.deleted", { type: "campaign", param: "campaignId" })
  async remove(@StoreAccess() a: StoreAccessContext, @Param("campaignId") id: string): Promise<void> {
    await this.svc.remove(a, id);
  }
}

/** The merchant's wheel: settings, a new round, the recent spins (with the winners' names and phones). */
@Controller("stores/:storeId/wheel")
@UseGuards(SessionGuard, StoreAccessGuard)
export class StoreWheelController {
  constructor(@Inject(CampaignsService) private readonly svc: CampaignsService) {}

  @Get()
  @RequirePermission("discounts.manage")
  get(@StoreAccess() a: StoreAccessContext) {
    return this.svc.wheel(a);
  }

  @Put()
  @RequirePermission("discounts.manage")
  @Audit("wheel.saved")
  save(@StoreAccess() a: StoreAccessContext, @Body() body: unknown) {
    return this.svc.saveWheel(a, body);
  }

  @Post("new-round")
  @HttpCode(200)
  @RequirePermission("discounts.manage")
  @Audit("wheel.new_round")
  newRound(@StoreAccess() a: StoreAccessContext) {
    return this.svc.newRound(a);
  }

  @Post("delete")
  @HttpCode(204)
  @RequirePermission("discounts.manage")
  @Audit("wheel.deleted")
  async remove(@StoreAccess() a: StoreAccessContext): Promise<void> {
    await this.svc.removeWheel(a);
  }
}

/**
 * The wheel on a live store's own host (`/api/shop/wheel`). Reading is public (a shopper sees the slices, never the chances); spinning
 * needs the customer session of THIS store. A store that is not live is the same 404 as a missing one.
 */
@Controller("public/stores/:label/wheel")
export class PublicWheelController {
  constructor(
    @Inject(CampaignsService) private readonly svc: CampaignsService,
    @Inject(CheckoutService) private readonly checkout: CheckoutService,
    @Inject(CustomerAuthService) private readonly auth: CustomerAuthService,
    @Inject(CONFIG) private readonly config: ApiConfig,
  ) {}

  @Get()
  async get(@Param("label") label: string, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    res.setHeader("Cache-Control", "no-store");
    const storeId = await this.checkout.liveStoreId(label);
    const s = await shopperOf(req, this.config, this.auth, storeId);
    return { wheel: await this.svc.publicWheel(storeId, s.customerId) };
  }

  @Post("spin")
  @HttpCode(200)
  async spin(@Param("label") label: string, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    res.setHeader("Cache-Control", "no-store");
    const storeId = await this.checkout.liveStoreId(label);
    const s = await shopperOf(req, this.config, this.auth, storeId);
    if (!s.customerId) throw new UnauthorizedException();
    return this.svc.spin(storeId, s.customerId, s.ipKey);
  }
}
