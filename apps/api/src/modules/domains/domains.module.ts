import { Global, Module } from "@nestjs/common";
import type { RateLimiter } from "../../auth/ports.js";
import type { ApiConfig } from "../../config/env.js";
import { CONFIG, DNS_RESOLVER, RATE_LIMITER } from "../../config/tokens.js";
import { StoreDomainsService, StoreHosts } from "./application/domains.service.js";
import type { DnsResolver } from "./application/ports.js";
import { createStoreDomainsService, createStoreHosts } from "./infrastructure/compose.js";
import { InternalTlsController, PublicHostsController, StoreDomainController } from "./interface/domains.controllers.js";

/** Custom domains (D-DOMAINS). Global: StoreHosts is used by the CSRF guard and by the modules that build links to a store. */
@Global()
@Module({
  controllers: [StoreDomainController, PublicHostsController, InternalTlsController],
  providers: [
    { provide: StoreHosts, useFactory: (c: ApiConfig) => createStoreHosts({ rootDomain: c.rootDomain, protocol: c.protocol }), inject: [CONFIG] },
    {
      provide: StoreDomainsService,
      useFactory: (c: ApiConfig, l: RateLimiter, dns: DnsResolver | null) => createStoreDomainsService({ rootDomain: c.rootDomain, originIps: c.customDomainOriginIps, hosting: c.dnsHosting, protocol: c.protocol, limiter: l, dns: dns ?? undefined }),
      inject: [CONFIG, RATE_LIMITER, DNS_RESOLVER],
    },
  ],
  exports: [StoreHosts],
})
export class DomainsModule {}
