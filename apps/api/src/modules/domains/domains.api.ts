/** Public API of the domains module (docs/architecture/modules.md). Free of NestJS; app.module.ts imports domains.module.ts directly. */
export { StoreDomainsService, StoreHosts } from "./application/domains.service.js";
export { createStoreDomainsService, createStoreHosts } from "./infrastructure/compose.js";
export type { DnsResolver } from "./application/ports.js";
