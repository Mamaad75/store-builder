import { Body, Controller, Get, HttpCode, Inject, NotFoundException, Param, Post, Put, Query, Req, Res, UseGuards } from "@nestjs/common";
import type { Request, Response } from "express";
import { SessionGuard } from "../../../auth/session.guard.js";
import { RequirePermission, StoreAccess, StoreAccessGuard, type StoreAccessContext } from "../../access/access.api.js";
import { StoreDomainsService, StoreHosts } from "../application/domains.service.js";

/** The merchant's custom domain (domain.manage: the owner, and a manager if the role allows it). Audited in the same transactions. */
@Controller("stores/:storeId/domain")
@UseGuards(SessionGuard, StoreAccessGuard)
export class StoreDomainController {
  constructor(
    @Inject(StoreDomainsService) private readonly domains: StoreDomainsService,
    @Inject(StoreHosts) private readonly hosts: StoreHosts,
  ) {}

  @Get()
  @RequirePermission("domain.manage")
  state(@StoreAccess() a: StoreAccessContext) {
    return this.domains.state(a.storeId);
  }

  @Put("custom")
  @RequirePermission("domain.manage")
  async add(@StoreAccess() a: StoreAccessContext, @Body() body: unknown) {
    return this.forgetting(await this.domains.add(a, body));
  }

  @Post("custom/check")
  @HttpCode(200)
  @RequirePermission("domain.manage")
  async check(@StoreAccess() a: StoreAccessContext) {
    return this.forgetting(await this.domains.check(a));
  }

  @Post("custom/delete")
  @HttpCode(200)
  @RequirePermission("domain.manage")
  async remove(@StoreAccess() a: StoreAccessContext) {
    const before = await this.domains.state(a.storeId);
    const after = await this.domains.remove(a);
    if (before.custom) this.hosts.forget(null, before.custom.host);
    return this.forgetting(after);
  }

  /** This instance stops serving a stale answer at once (other instances within the cache window). */
  private forgetting<T extends { subdomainHost: string | null; custom: { host: string } | null }>(s: T): T {
    this.hosts.forget(s.subdomainHost ? s.subdomainHost.split(".")[0]! : null, s.custom?.host ?? null);
    return s;
  }
}

/** Host lookups for the web edge. Public on purpose: they say only what anyone learns by opening the host. Never cached by browsers. */
@Controller("public")
export class PublicHostsController {
  constructor(@Inject(StoreHosts) private readonly hosts: StoreHosts) {}

  @Get("hosts/:host")
  async host(@Param("host") host: string, @Res({ passthrough: true }) res: Response) {
    res.setHeader("Cache-Control", "no-store");
    const h = host.toLowerCase();
    const label = /^[a-z0-9.-]{3,253}$/.test(h) ? await this.hosts.labelForHost(h) : null;
    if (!label) throw new NotFoundException();
    return { label, canonicalHost: await this.hosts.canonicalHost(label) };
  }

  @Get("stores/:label/canonical-host")
  async canonical(@Param("label") label: string, @Res({ passthrough: true }) res: Response) {
    res.setHeader("Cache-Control", "no-store");
    if (!/^[a-z0-9-]{1,63}$/.test(label)) throw new NotFoundException();
    return { host: await this.hosts.canonicalHost(label) };
  }
}

/**
 * Caddy's on-demand TLS asks here before obtaining a certificate for a host it has never seen: 200 only for a VERIFIED custom domain, so
 * nobody can make the platform request certificates for random names. Called by Caddy directly on the internal network; a request that
 * came through the edge (it carries X-Forwarded-For) is refused, and the edge does not route /api/internal/* to the API at all.
 */
@Controller("internal/tls")
export class InternalTlsController {
  constructor(@Inject(StoreHosts) private readonly hosts: StoreHosts) {}

  @Get("ask")
  async ask(@Query("domain") domain: string | undefined, @Req() req: Request): Promise<{ ok: true }> {
    if (req.headers["x-forwarded-for"] !== undefined) throw new NotFoundException();
    const h = typeof domain === "string" ? domain.toLowerCase() : "";
    if (!/^[a-z0-9.-]{3,253}$/.test(h) || !(await this.hosts.allowsCertificate(h))) throw new NotFoundException();
    return { ok: true };
  }
}
