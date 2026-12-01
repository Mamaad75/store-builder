import type { DomainCheckProblem } from "@store-builder/shared/modules/domains/custom-domain";

export interface CustomDomainRow {
  id: string;
  storeId: string;
  host: string;
  verifyToken: string;
  verifiedAt: Date | null;
  checkedAt: Date | null;
  checkProblem: DomainCheckProblem | null;
  createdAt: Date;
}

export interface DomainAudit {
  storeId: string;
  actorId: string | null;
  action: "domain.custom_added" | "domain.custom_verified" | "domain.custom_removed";
  host: string;
}

export interface DomainRepository {
  /** The store's platform subdomain label, or null. */
  subdomainOf(storeId: string): Promise<string | null>;
  customOf(storeId: string): Promise<CustomDomainRow | null>;
  /**
   * Adds the store's custom domain, in one transaction with its audit row. A claim by ANOTHER store that is unverified and older than
   * `staleBefore` is released first (no squatting); any other existing claim makes it return "taken". "limit" when the store has one.
   */
  addCustom(storeId: string, host: string, token: string, staleBefore: Date, audit: DomainAudit): Promise<"added" | "taken" | "limit">;
  /** Records a DNS check; `activate` sets verifiedAt (once) and audits it in the same transaction. */
  recordCheck(id: string, at: Date, problem: DomainCheckProblem | null, activate: DomainAudit | null): Promise<void>;
  /** Removes the store's custom domain (with its audit row); the removed host, or null when there was none. */
  removeCustom(storeId: string, audit: Omit<DomainAudit, "host" | "action">): Promise<string | null>;
  /** The subdomain label of the store behind a VERIFIED custom host (store must still have a subdomain), or null. */
  labelForCustomHost(host: string): Promise<string | null>;
  /** The verified custom host of the store with this subdomain label (null when none); undefined when the label is unknown. */
  customHostForLabel(label: string): Promise<string | null | undefined>;
}

/** DNS lookups, injected (the application layer does no I/O of its own). Errors other than "no such record" throw. */
export interface DnsResolver {
  /** TXT records of a name, each joined from its strings; [] when there are none. */
  txt(name: string): Promise<string[]>;
  /** IPv4 addresses a name resolves to (following CNAMEs); [] when there are none. */
  ipv4(name: string): Promise<string[]>;
}

export interface DomainDeps {
  rootDomain: string;
  /** CUSTOM_DOMAIN_ORIGIN_IPS: when set (a CDN in front of the root), merchants point an A record at these instead of a CNAME. */
  originIps?: readonly string[];
  protocol: "http" | "https";
  now: () => Date;
  /** A random URL-safe token (the TXT ownership value). */
  token: () => string;
  /** Throttles DNS checks per store; true = allowed. */
  allowCheck: (storeId: string) => Promise<{ allowed: boolean; retryAfterSeconds: number }>;
}
