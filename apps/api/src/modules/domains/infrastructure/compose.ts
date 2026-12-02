import { randomBytes } from "node:crypto";
import type { RateLimiter } from "../../../auth/ports.js";
import { StoreDomainsService, StoreHosts } from "../application/domains.service.js";
import type { DnsHosting, DnsResolver } from "../application/ports.js";
import { log } from "../../../lib/log.js";
import { createNodeDnsResolver } from "./node-dns.js";
import { createPowerDnsHosting } from "./powerdns-hosting.js";
import { PrismaDomainRepository } from "./prisma-domains.repository.js";

export function createStoreDomainsService(o: {
  rootDomain: string;
  originIps?: readonly string[];
  protocol: "http" | "https";
  limiter: RateLimiter;
  dns?: DnsResolver;
  dnsServers?: string[];
  /** Our nameservers: a ready adapter (tests), or the PowerDNS settings; absent = the platform does not host DNS. */
  hosting?: DnsHosting | { apiUrl: string; apiKey: string; nameservers: readonly string[] } | null;
}): StoreDomainsService {
  const hosting = !o.hosting ? null : "putZone" in o.hosting ? o.hosting : createPowerDnsHosting(o.hosting);
  return new StoreDomainsService(new PrismaDomainRepository(), o.dns ?? createNodeDnsResolver(o.dnsServers), {
    rootDomain: o.rootDomain,
    originIps: o.originIps,
    protocol: o.protocol,
    now: () => new Date(),
    token: () => randomBytes(18).toString("base64url"),
    // DNS lookups are slow and reach outside: 20 checks per store per 10 minutes.
    allowCheck: (storeId) => o.limiter.consume(`domain-check:${storeId}`, { limit: 20, windowSeconds: 600 }),
    log: (message, error) => log.warn("domains.dns_hosting", { message, error: error instanceof Error ? error.message : String(error) }),
  }, hosting);
}

export function createStoreHosts(o: { rootDomain: string; protocol: "http" | "https" }): StoreHosts {
  return new StoreHosts(new PrismaDomainRepository(), { rootDomain: o.rootDomain, protocol: o.protocol, ttlMs: 30_000, maxEntries: 10_000, now: () => Date.now() });
}
