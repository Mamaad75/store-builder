import {
  CUSTOM_DOMAIN_MODE_MESSAGES,
  CUSTOM_HOST_MESSAGES,
  isApexDomain,
  UNVERIFIED_CLAIM_HOURS,
  addCustomDomainSchema,
  normalizeCustomHost,
  verifyRecordName,
  verifyRecordValue,
  type CustomDomainMode,
  type DomainCheckProblem,
} from "@store-builder/shared/modules/domains/custom-domain";
import { CustomDomainLimitError, CustomDomainTakenError, DnsHostingUnavailableError, DomainCheckRateLimitedError } from "@store-builder/shared/modules/domains/errors";
import { SubdomainRequiredError } from "@store-builder/shared/modules/publishing/errors";
import { ValidationError } from "@store-builder/shared/modules/stores/errors";
import { evaluateDomainCheck, evaluateNameserverCheck } from "../domain/check.js";
import type { CustomDomainRow, DnsHosting, DnsResolver, DomainDeps, DomainRepository, ZoneRecord } from "./ports.js";

/** TTL of the records we host: short enough that a change (another server IP) spreads within minutes. */
const ZONE_TTL = 300;

export interface StoreDomainState {
  subdomainHost: string | null;
  custom: {
    host: string;
    mode: CustomDomainMode;
    status: "pending" | "active";
    verify: { name: string; value: string };
    routing: { cnameTarget: string | null; ips: string[] };
    verifiedAt: string | null;
    checkedAt: string | null;
    problem: DomainCheckProblem | null;
    createdAt: string;
    zone: { nameservers: string[]; records: { name: string; type: string; content: string }[] | null } | null;
  } | null;
  canonicalOrigin: string | null;
  nameservers: string[] | null;
}

const bareRoot = (root: string) => root.replace(/:\d+$/, "");
/**
 * Development and E2E run the platform on a port (APP_ROOT_DOMAIN=localhost:3100); a custom domain is then reached on that same port.
 * Production roots have no port, so this returns the host unchanged there.
 */
export const withRootPort = (host: string, root: string) => {
  const port = /:(\d+)$/.exec(root)?.[1];
  return port ? `${host}:${port}` : host;
};

/**
 * The merchant's side of custom domains (permission domain.manage): add a domain, check its DNS (ownership TXT + routing to our server),
 * remove it. A domain becomes ACTIVE (verified) only when both checks pass; from then on it is the store's canonical address.
 */
export class StoreDomainsService {
  constructor(
    private readonly repo: DomainRepository,
    private readonly dns: DnsResolver,
    private readonly deps: DomainDeps,
    /** Our nameservers (PowerDNS); null when the platform does not host DNS (mode "nameservers" is then refused). */
    private readonly hosting: DnsHosting | null = null,
  ) {}

  async state(storeId: string): Promise<StoreDomainState> {
    const [label, custom] = await Promise.all([this.repo.subdomainOf(storeId), this.repo.customOf(storeId)]);
    return this.view(label, custom);
  }

  async add(a: { storeId: string; actorId: string }, body: unknown): Promise<StoreDomainState> {
    const parsed = addCustomDomainSchema.safeParse(body);
    if (!parsed.success) throw new ValidationError({ host: [CUSTOM_HOST_MESSAGES.invalid] });
    const n = normalizeCustomHost(parsed.data.host, this.deps.rootDomain);
    if (!n.ok) throw new ValidationError({ host: [CUSTOM_HOST_MESSAGES[n.reason]] });
    const mode = parsed.data.mode ?? "records";
    if (mode === "nameservers" && !this.hosting) throw new ValidationError({ mode: [CUSTOM_DOMAIN_MODE_MESSAGES.unavailable] });
    if (mode === "nameservers" && !isApexDomain(n.host)) throw new ValidationError({ host: [CUSTOM_DOMAIN_MODE_MESSAGES.notApex] });
    if (!(await this.repo.subdomainOf(a.storeId))) throw new SubdomainRequiredError();
    // Creating a zone reaches our DNS server and the domain's current DNS: throttled like the checks.
    if (mode === "nameservers") {
      const gate = await this.deps.allowCheck(a.storeId);
      if (!gate.allowed) throw new DomainCheckRateLimitedError(gate.retryAfterSeconds);
      // Dangling delegation: a domain whose nameservers ALREADY point at us (its last store removed it, or the store was deleted, and
      // nobody switched them back) would pass the check at once for anyone. Only the store that held it last may take it again this way.
      const ns = await this.dns.ns(n.host).catch(() => [] as string[]);
      if (evaluateNameserverCheck({ ns, ours: this.hosting!.nameservers }) === null && (await this.repo.lastHolderOf(n.host)) !== a.storeId) {
        throw new ValidationError({ host: [CUSTOM_DOMAIN_MODE_MESSAGES.alreadyDelegated] });
      }
    }
    // Read before the claim: the records to copy come from the domain's CURRENT DNS (before the merchant switches nameservers).
    const records = mode === "nameservers" ? await this.zoneRecords(n.host) : null;
    const staleBefore = new Date(this.deps.now().getTime() - UNVERIFIED_CLAIM_HOURS * 3600_000);
    const r = await this.repo.addCustom(a.storeId, n.host, this.deps.token(), mode, staleBefore, { storeId: a.storeId, actorId: a.actorId, action: "domain.custom_added", host: n.host });
    if (r === "taken") throw new CustomDomainTakenError();
    if (r === "limit") throw new CustomDomainLimitError();
    // The zone is written only AFTER the claim succeeded: a store can never change the zone of a domain another store holds. A zone left
    // over from a released stale claim is replaced (nameservers) or removed (records).
    if (this.hosting) {
      try {
        if (records) await this.hosting.putZone(n.host, records);
        else await this.hosting.deleteZone(n.host);
      } catch (e) {
        if (!records) this.deps.log?.("dns hosting: stale zone not removed", e);
        else {
          await this.repo.removeCustom(a.storeId, { storeId: a.storeId, actorId: a.actorId });
          this.deps.log?.("dns hosting: zone not created", e);
          throw new DnsHostingUnavailableError();
        }
      }
    }
    return this.state(a.storeId);
  }

  /**
   * The zone of a domain on our nameservers: the domain and www to our server, plus its mail records as they are now (MX, the A records of
   * mail servers inside the domain, the domain's TXT such as SPF, and DMARC), so switching nameservers does not cut off the merchant's
   * email. Lookups that fail are skipped; the merchant sees the copied records in the panel.
   */
  private async zoneRecords(host: string): Promise<ZoneRecord[]> {
    const ips = await this.platformIps().catch(() => [] as string[]);
    if (ips.length === 0) throw new DnsHostingUnavailableError();
    const records: ZoneRecord[] = [
      { name: "@", type: "A", ttl: ZONE_TTL, values: ips },
      { name: "www", type: "A", ttl: ZONE_TTL, values: ips },
    ];
    const quiet = <T>(p: Promise<T[]>) => p.catch(() => [] as T[]);
    const [mx, txt, dmarc] = await Promise.all([quiet(this.dns.mx(host)), quiet(this.dns.txt(host)), quiet(this.dns.txt(`_dmarc.${host}`))]);
    if (mx.length) {
      records.push({ name: "@", type: "MX", ttl: ZONE_TTL, values: mx.map((m) => `${m.priority} ${m.exchange.toLowerCase().replace(/\.$/, "")}`) });
      const inside = [...new Set(mx.map((m) => m.exchange.toLowerCase().replace(/\.$/, "")).filter((x) => x.endsWith(`.${host}`)))];
      for (const exchange of inside) {
        const name = exchange.slice(0, -(host.length + 1));
        if (name === "www" || name.startsWith("_")) continue;
        const a = await quiet(this.dns.ipv4(exchange));
        if (a.length) records.push({ name, type: "A", ttl: ZONE_TTL, values: a });
      }
    }
    const ownTxt = txt.filter((t) => !t.startsWith("storebuilder-verify="));
    if (ownTxt.length) records.push({ name: "@", type: "TXT", ttl: ZONE_TTL, values: ownTxt });
    if (dmarc.length) records.push({ name: "_dmarc", type: "TXT", ttl: ZONE_TTL, values: dmarc });
    return records;
  }

  /**
   * Looks the domain up in DNS now. Records: ownership first (TXT), then routing (does it resolve to the same address as our root domain).
   * Nameservers: has the domain been delegated to our nameservers.
   */
  async check(a: { storeId: string; actorId: string }): Promise<StoreDomainState> {
    const row = await this.repo.customOf(a.storeId);
    if (!row) return this.state(a.storeId);
    const gate = await this.deps.allowCheck(a.storeId);
    if (!gate.allowed) throw new DomainCheckRateLimitedError(gate.retryAfterSeconds);
    const problem = await this.problemOf(row);
    const activate = problem === null && !row.verifiedAt ? { storeId: a.storeId, actorId: a.actorId, action: "domain.custom_verified" as const, host: row.host } : null;
    await this.repo.recordCheck(row.id, this.deps.now(), problem, activate);
    return this.state(a.storeId);
  }

  /**
   * The domains-check job (every few minutes): checks the unverified domains of the last 72 hours, so a merchant who switched the
   * nameservers (or added the records) does not have to come back and press «بررسی رکوردها». Activations are audited without an actor.
   * One failing lookup is recorded on its row (dns_error) and never stops the others.
   */
  async checkPending(limit = 100): Promise<{ checked: number; activated: number }> {
    const createdAfter = new Date(this.deps.now().getTime() - UNVERIFIED_CLAIM_HOURS * 3600_000);
    let checked = 0;
    let activated = 0;
    for (const row of await this.repo.pendingCustom(createdAfter, limit)) {
      const problem = await this.problemOf(row);
      const activate = problem === null ? { storeId: row.storeId, actorId: null, action: "domain.custom_verified" as const, host: row.host } : null;
      await this.repo.recordCheck(row.id, this.deps.now(), problem, activate);
      checked++;
      if (activate) activated++;
    }
    return { checked, activated };
  }

  async remove(a: { storeId: string; actorId: string }): Promise<StoreDomainState> {
    const host = await this.repo.removeCustom(a.storeId, { storeId: a.storeId, actorId: a.actorId });
    // Whatever the mode, no zone outlives its claim (a failure is logged: a zone nobody delegates to answers no one).
    if (host && this.hosting) await this.hosting.deleteZone(host).catch((e) => this.deps.log?.("dns hosting: zone not removed", e));
    return this.state(a.storeId);
  }

  /** The addresses a merchant's domain must resolve to: the configured origin IPs, else whatever our root domain resolves to. */
  private platformIps(): Promise<string[]> {
    return this.deps.originIps?.length ? Promise.resolve([...this.deps.originIps]) : this.dns.ipv4(bareRoot(this.deps.rootDomain));
  }

  private async problemOf(row: CustomDomainRow): Promise<DomainCheckProblem | null> {
    try {
      if (row.mode === "nameservers") return evaluateNameserverCheck({ ns: await this.dns.ns(row.host), ours: this.hosting?.nameservers ?? [] });
      const [txt, hostIps, platformIps] = await Promise.all([this.dns.txt(verifyRecordName(row.host)), this.dns.ipv4(row.host), this.platformIps()]);
      return evaluateDomainCheck({ token: row.verifyToken, txt, hostIps, platformIps });
    } catch {
      return "dns_error";
    }
  }

  private async view(label: string | null, custom: CustomDomainRow | null): Promise<StoreDomainState> {
    const root = bareRoot(this.deps.rootDomain);
    const sub = label ? `${label}.${this.deps.rootDomain}` : null;
    let ips: string[] = [];
    if (custom) ips = await this.platformIps().catch(() => []);
    // Behind a CDN the store subdomain resolves to the CDN, which does not serve the merchant's domain: only an A record to our IPs works.
    const direct = !!this.deps.originIps?.length;
    const zone =
      custom?.mode === "nameservers"
        ? { nameservers: [...(this.hosting?.nameservers ?? [])], records: this.hosting ? await this.hosting.readZone(custom.host).catch(() => null) : null }
        : null;
    return {
      subdomainHost: sub,
      custom: custom && {
        host: custom.host,
        mode: custom.mode,
        status: custom.verifiedAt ? "active" : "pending",
        verify: { name: verifyRecordName(custom.host), value: verifyRecordValue(custom.verifyToken) },
        routing: { cnameTarget: direct ? null : label ? `${label}.${root}` : root, ips },
        verifiedAt: custom.verifiedAt?.toISOString() ?? null,
        checkedAt: custom.checkedAt?.toISOString() ?? null,
        problem: custom.checkProblem,
        createdAt: custom.createdAt.toISOString(),
        zone,
      },
      canonicalOrigin: custom?.verifiedAt ? `${this.deps.protocol}://${withRootPort(custom.host, this.deps.rootDomain)}` : sub ? `${this.deps.protocol}://${sub}` : null,
      nameservers: this.hosting ? [...this.hosting.nameservers] : null,
    };
  }
}

/**
 * Host <-> store lookups for the edge, the CSRF guard and absolute links (payment return, SMS). Answers are cached briefly (a newly
 * verified domain takes effect within `ttlMs`); unknown hosts are cached too, so a flood of random hosts costs one query each per window.
 */
export class StoreHosts {
  private readonly cache = new Map<string, { at: number; value: unknown }>();
  constructor(
    private readonly repo: Pick<DomainRepository, "labelForCustomHost" | "customHostForLabel">,
    private readonly o: { rootDomain: string; protocol: "http" | "https"; ttlMs: number; maxEntries: number; now: () => number },
  ) {}

  private async cached<T>(key: string, load: () => Promise<T>): Promise<T> {
    const hit = this.cache.get(key);
    if (hit && this.o.now() - hit.at < this.o.ttlMs) return hit.value as T;
    const value = await load();
    if (this.cache.size >= this.o.maxEntries) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(key, { at: this.o.now(), value });
    return value;
  }

  /** The store label behind a verified custom host, or null (not a store domain). */
  labelForHost(host: string): Promise<string | null> {
    const h = host.toLowerCase();
    return this.cached(`h:${h}`, () => this.repo.labelForCustomHost(h));
  }

  /**
   * May the edge obtain a certificate for this name on demand? The platform's own names (root, www, media), every existing store
   * subdomain, and verified custom domains; nothing else. Production serves the platform names from a wildcard certificate and asks only
   * for custom domains; a server without a DNS-01 wildcard (DNS-only, HTTP-01 per name) asks for all of them.
   */
  async allowsCertificate(host: string): Promise<boolean> {
    const h = host.toLowerCase();
    const root = this.o.rootDomain.replace(/:\d+$/, "").toLowerCase();
    if (h === root || h === `www.${root}` || h === `media.${root}`) return true;
    if (h.endsWith(`.${root}`)) {
      const label = h.slice(0, -(root.length + 1));
      if (!/^[a-z0-9-]+$/.test(label)) return false;
      return (await this.cached(`l:${label}`, () => this.repo.customHostForLabel(label))) !== undefined;
    }
    return (await this.labelForHost(h)) !== null;
  }

  /** The host shoppers should use: the verified custom domain, else `<label>.<root>`. */
  async canonicalHost(label: string): Promise<string> {
    const custom = await this.cached(`l:${label}`, () => this.repo.customHostForLabel(label));
    return custom ? withRootPort(custom, this.o.rootDomain) : `${label}.${this.o.rootDomain}`;
  }

  async canonicalOrigin(label: string): Promise<string> {
    return `${this.o.protocol}://${await this.canonicalHost(label)}`;
  }

  /** Every origin the store's shoppers may post from: the subdomain always, plus the verified custom domain. */
  async originsOf(label: string): Promise<string[]> {
    const sub = `${this.o.protocol}://${label}.${this.o.rootDomain}`;
    const custom = await this.cached(`l:${label}`, () => this.repo.customHostForLabel(label));
    return custom ? [sub, `${this.o.protocol}://${withRootPort(custom, this.o.rootDomain)}`] : [sub];
  }

  /** Forget everything about a store (after a change by its merchant, on this instance). */
  forget(label: string | null, host: string | null): void {
    if (label) this.cache.delete(`l:${label}`);
    if (host) {
      this.cache.delete(`h:${host}`);
      this.cache.delete(`h:www.${host}`);
    }
  }
}
