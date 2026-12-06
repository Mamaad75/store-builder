import { Body, Controller, Headers, HttpCode, Inject, NotFoundException, Param, Post, Res } from "@nestjs/common";
import type { Response } from "express";
import { TorobFeedService } from "../application/torob.service.js";

const LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/**
 * Torob's product API for one store, reached on the store's OWN host at POST /torob_api/v3/products (the web edge forwards it here with
 * the label from the host). Public but token-protected. Read-only (POST only because Torob sends its query as a body), so the CSRF guard
 * lets it through without an Origin when no cookie is sent (see OriginGuard). Answers in Torob's own shapes, never cached.
 */
@Controller("public/stores/:label/torob")
export class TorobController {
  constructor(@Inject(TorobFeedService) private readonly feed: TorobFeedService) {}

  @Post("products")
  @HttpCode(200)
  async products(@Param("label") label: string, @Headers("x-torob-token") token: string | undefined, @Body() body: unknown, @Res() res: Response): Promise<void> {
    if (!LABEL_RE.test(label)) throw new NotFoundException();
    const r = await this.feed.products(label, token, body);
    res.setHeader("Cache-Control", "no-store");
    res.status(r.status).json(r.body);
  }
}
