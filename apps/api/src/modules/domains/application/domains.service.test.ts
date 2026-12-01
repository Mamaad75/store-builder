import { describe, expect, it } from "vitest";
import { CustomDomainLimitError, CustomDomainTakenError, DomainCheckRateLimitedError } from "@store-builder/shared/modules/domains/errors";
import { SubdomainRequiredError } from "@store-builder/shared/modules/publishing/errors";
import { ValidationError } from "@store-builder/shared/modules/stores/errors";
import { StoreDomainsService, StoreHosts } from "./domains.service.js";
import type { CustomDomainRow, DnsResolver, DomainAudit, DomainRepository } from "./ports.js";

const ROOT = "platform.ir";
const SERVER = "95.38.176.68";

/** An in-memory repository with the same rules as the Prisma one (one per store; a stale unverified claim is released). */
function memoryRepo() {
  const subs = new Map<string, string>([["s1", "shop"], ["s2", "other"]]);
  const rows: CustomDomainRow[] = [];
  const audits: DomainAudit[] = [];
  let id = 0;
  const repo: DomainRepository = {
    subdomainOf: async (storeId) => subs.get(storeId) ?? null,
    customOf: async (storeId) => rows.find((r) => r.storeId === storeId) ?? null,
    addCustom: async (storeId, host, token, staleBefore, a) => {
      if (rows.some((r) => r.storeId === storeId)) return "limit";
      const other = rows.find((r) => r.host === host);
      if (other) {
        if (other.verifiedAt || other.createdAt >= staleBefore) return "taken";
        rows.splice(rows.indexOf(other), 1);
      }
      rows.push({ id: `d${++id}`, storeId, host, verifyToken: token, verifiedAt: null, checkedAt: null, checkProblem: null, createdAt: new Date(now) });
      audits.push(a);
      return "added";
    },
    recordCheck: async (rid, at, problem, activate) => {
      const r = rows.find((x) => x.id === rid)!;
      r.checkedAt = at;
      r.checkProblem = problem;
      if (activate) {
        r.verifiedAt = at;
        audits.push(activate);
      }
    },
    removeCustom: async (storeId, a) => {
      const r = rows.find((x) => x.storeId === storeId);
      if (!r) return null;
      rows.splice(rows.indexOf(r), 1);
      audits.push({ ...a, action: "domain.custom_removed", host: r.host });
      return r.host;
    },
    labelForCustomHost: async (host) => {
      const r = rows.find((x) => x.host === host && x.verifiedAt);
      return r ? (subs.get(r.storeId) ?? null) : null;
    },
    customHostForLabel: async (label) => {
      const sid = [...subs].find(([, l]) => l === label)?.[0];
      if (!sid) return undefined;
      return rows.find((x) => x.storeId === sid && x.verifiedAt)?.host ?? null;
    },
  };
  return { repo, rows, audits, subs };
}

let now = Date.parse("2026-12-01T10:00:00Z");
function setup(dnsAnswers: { txt?: Record<string, string[]>; ipv4?: Record<string, string[]>; fail?: boolean } = {}, allowed = true, originIps?: string[]) {
  const m = memoryRepo();
  const dns: DnsResolver = {
    txt: async (n) => {
      if (dnsAnswers.fail) throw Object.assign(new Error("timeout"), { code: "ETIMEOUT" });
      return dnsAnswers.txt?.[n] ?? [];
    },
    ipv4: async (n) => (n === ROOT ? [SERVER] : (dnsAnswers.ipv4?.[n] ?? [])),
  };
  const svc = new StoreDomainsService(m.repo, dns, { rootDomain: ROOT, originIps, protocol: "https", now: () => new Date(now), token: () => "tok_abcdefghijklmnop", allowCheck: async () => ({ allowed, retryAfterSeconds: 60 }) });
  return { ...m, svc, dns };
}
const a = (storeId = "s1") => ({ storeId, actorId: "u1" });

describe("StoreDomainsService", () => {
  it("behind a CDN (CUSTOM_DOMAIN_ORIGIN_IPS): an A record to the origin IPs, no CNAME; the check compares against them, not the root", async () => {
    const CDN = "185.143.233.1";
    const t = setup({ txt: { "_storebuilder.shop.example.ir": ["storebuilder-verify=tok_abcdefghijklmnop"] }, ipv4: { "shop.example.ir": [CDN] } }, true, [SERVER]);
    t.dns.ipv4 = async (n) => (n === ROOT ? [CDN] : n === "shop.example.ir" ? [CDN] : []); // the root (and a CNAME to the subdomain) resolve to the CDN
    const s = await t.svc.add(a(), { host: "shop.example.ir" });
    expect(s.custom!.routing).toEqual({ cnameTarget: null, ips: [SERVER] });
    expect((await t.svc.check(a())).custom).toMatchObject({ status: "pending", problem: "not_pointing" }); // via the CDN: refused
    t.dns.ipv4 = async (n) => (n === ROOT ? [CDN] : n === "shop.example.ir" ? [SERVER] : []);
    expect((await t.svc.check(a())).custom).toMatchObject({ status: "active", problem: null }); // straight at our server: active
  });

  it("adds a normalised domain as pending, with the TXT and CNAME instructions, and audits it", async () => {
    const t = setup();
    const s = await t.svc.add(a(), { host: " HTTPS://Shop.Example.IR/ " });
    expect(s.custom).toMatchObject({ host: "shop.example.ir", status: "pending", verify: { name: "_storebuilder.shop.example.ir", value: "storebuilder-verify=tok_abcdefghijklmnop" }, routing: { cnameTarget: "shop.platform.ir", ips: [SERVER] } });
    expect(s.canonicalOrigin).toBe("https://shop.platform.ir"); // pending: the subdomain stays canonical
    expect(t.audits.map((x) => x.action)).toEqual(["domain.custom_added"]);
  });

  it("refuses invalid hosts, the platform's own names, a store without a subdomain, a second domain, and a domain another store holds", async () => {
    const t = setup();
    await expect(t.svc.add(a(), { host: "not a host" })).rejects.toBeInstanceOf(ValidationError);
    await expect(t.svc.add(a(), { host: "x.platform.ir" })).rejects.toBeInstanceOf(ValidationError);
    await expect(t.svc.add(a(), { host: "1.2.3.4" })).rejects.toBeInstanceOf(ValidationError);
    await expect(t.svc.add(a("s3"), { host: "a.example.ir" })).rejects.toBeInstanceOf(SubdomainRequiredError);
    await t.svc.add(a(), { host: "a.example.ir" });
    await expect(t.svc.add(a(), { host: "b.example.ir" })).rejects.toBeInstanceOf(CustomDomainLimitError);
    await expect(t.svc.add(a("s2"), { host: "a.example.ir" })).rejects.toBeInstanceOf(CustomDomainTakenError);
  });

  it("a stale unverified claim (older than 72 h) no longer blocks the real owner", async () => {
    const t = setup();
    await t.svc.add(a("s2"), { host: "a.example.ir" });
    now += 73 * 3600_000;
    const s = await t.svc.add(a(), { host: "a.example.ir" });
    expect(s.custom?.host).toBe("a.example.ir");
  });

  it("check: TXT missing -> txt_missing; TXT ok but not pointing -> not_pointing; both -> active and canonical, audited once", async () => {
    const answers: { txt: Record<string, string[]>; ipv4: Record<string, string[]> } = { txt: {}, ipv4: {} };
    const t = setup(answers);
    await t.svc.add(a(), { host: "shop.example.ir" });
    expect((await t.svc.check(a())).custom?.problem).toBe("txt_missing");
    answers.txt["_storebuilder.shop.example.ir"] = ["storebuilder-verify=tok_abcdefghijklmnop"];
    answers.ipv4["shop.example.ir"] = ["1.1.1.1"];
    expect((await t.svc.check(a())).custom).toMatchObject({ status: "pending", problem: "not_pointing" });
    answers.ipv4["shop.example.ir"] = [SERVER];
    const s = await t.svc.check(a());
    expect(s.custom).toMatchObject({ status: "active", problem: null });
    expect(s.canonicalOrigin).toBe("https://shop.example.ir");
    await t.svc.check(a());
    expect(t.audits.filter((x) => x.action === "domain.custom_verified")).toHaveLength(1);
  });

  it("check: a DNS failure is reported, never activates; checks are rate limited", async () => {
    const t = setup({ fail: true });
    await t.svc.add(a(), { host: "shop.example.ir" });
    expect((await t.svc.check(a())).custom).toMatchObject({ status: "pending", problem: "dns_error" });
    const limited = setup({}, false);
    await limited.svc.add(a(), { host: "shop.example.ir" });
    await expect(limited.svc.check(a())).rejects.toBeInstanceOf(DomainCheckRateLimitedError);
  });

  it("remove: the subdomain becomes canonical again; audited", async () => {
    const t = setup();
    await t.svc.add(a(), { host: "shop.example.ir" });
    const s = await t.svc.remove(a());
    expect(s.custom).toBeNull();
    expect(s.canonicalOrigin).toBe("https://shop.platform.ir");
    expect(t.audits.map((x) => x.action)).toEqual(["domain.custom_added", "domain.custom_removed"]);
  });
});

describe("StoreHosts", () => {
  it("maps only VERIFIED custom hosts, gives the canonical host and the allowed origins, and caches answers", async () => {
    const t = setup();
    let calls = 0;
    const counting = { ...t.repo, labelForCustomHost: async (h: string) => (calls++, t.repo.labelForCustomHost(h)) };
    let clock = 0;
    const hosts = new StoreHosts(counting, { rootDomain: ROOT, protocol: "https", ttlMs: 1000, maxEntries: 100, now: () => clock });
    await t.svc.add(a(), { host: "shop.example.ir" });
    expect(await hosts.labelForHost("shop.example.ir")).toBeNull(); // pending
    t.rows[0]!.verifiedAt = new Date();
    expect(await hosts.labelForHost("shop.example.ir")).toBeNull(); // still cached
    clock += 1001;
    expect(await hosts.labelForHost("SHOP.example.ir")).toBe("shop");
    expect(calls).toBe(2);
    expect(await hosts.canonicalHost("shop")).toBe("shop.example.ir");
    expect(await hosts.originsOf("shop")).toEqual(["https://shop.platform.ir", "https://shop.example.ir"]);
    expect(await hosts.canonicalHost("other")).toBe("other.platform.ir");
    hosts.forget("shop", "shop.example.ir");
    t.rows.length = 0;
    expect(await hosts.labelForHost("shop.example.ir")).toBeNull();
    expect(await hosts.canonicalOrigin("shop")).toBe("https://shop.platform.ir");
  });
});
