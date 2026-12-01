import { randomBytes } from "node:crypto";
import type { RateLimiter } from "../../../auth/ports.js";
import { StoreDomainsService, StoreHosts } from "../application/domains.service.js";
import type { DnsResolver } from "../application/ports.js";
import { createNodeDnsResolver } from "./node-dns.js";
import { PrismaDomainRepository } from "./prisma-domains.repository.js";

export function createStoreDomainsService(o: { rootDomain: string; originIps?: readonly string[]; protocol: "http" | "https"; limiter: RateLimiter; dns?: DnsResolver; dnsServers?: string[] }): StoreDomainsService {
  return new StoreDomainsService(new PrismaDomainRepository(), o.dns ?? createNodeDnsResolver(o.dnsServers), {
    rootDomain: o.rootDomain,
    originIps: o.originIps,
    protocol: o.protocol,
    now: () => new Date(),
    token: () => randomBytes(18).toString("base64url"),
    // DNS lookups are slow and reach outside: 20 checks per store per 10 minutes.
    allowCheck: (storeId) => o.limiter.consume(`domain-check:${storeId}`, { limit: 20, windowSeconds: 600 }),
  });
}

export function createStoreHosts(o: { rootDomain: string; protocol: "http" | "https" }): StoreHosts {
  return new StoreHosts(new PrismaDomainRepository(), { rootDomain: o.rootDomain, protocol: o.protocol, ttlMs: 30_000, maxEntries: 10_000, now: () => Date.now() });
}
