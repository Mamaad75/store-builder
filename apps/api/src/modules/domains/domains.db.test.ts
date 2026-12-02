import { createServer, type Server } from "node:http";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { storeDomainStateDto } from "@store-builder/shared/api/schemas";
import { createApp } from "../../app.js";
import { TokenService } from "../../auth/token.js";
import { listenFetchable, testConfig } from "../../__tests__/helpers.js";
import { makeStore, makeUser, prisma, resetDb } from "../../test/db-helpers.js";

/** Custom domains (D-DOMAINS) on real PostgreSQL, over HTTP, with DNS answers the test controls. */
const PLATFORM = "http://localhost:3000";
const SERVER_IP = "95.38.176.68";
const config = { ...testConfig, databaseUrl: process.env.DATABASE_URL!, trustProxyHops: 1 };
const sessions = new TokenService(config.authSecret, config.sessionMaxAgeSeconds);

const dnsTxt = new Map<string, string[]>();
const dnsA = new Map<string, string[]>();
const dnsNs = new Map<string, string[]>();
const dns = {
  txt: async (name: string) => dnsTxt.get(name) ?? [],
  ipv4: async (name: string) => (name === "localhost" ? [SERVER_IP] : (dnsA.get(name) ?? [])),
  ns: async (name: string) => dnsNs.get(name) ?? [],
  mx: async (name: string) => (name === "koorowshcoffee.ir" ? [{ priority: 10, exchange: "mx.mailhost.net" }] : []),
};

/** A minimal PowerDNS API (the calls the adapter makes), so the whole chain runs over HTTP: key check, create (409 on a duplicate), read, delete. */
const PDNS_KEY = "test-pdns-api-key-0123456789abcdef";
const pdnsZones = new Map<string, unknown>();
let pdns: Server;
let pdnsUrl = "";
beforeAll(async () => {
  pdns = createServer((req, res) => {
    const send = (status: number, body?: unknown) => res.writeHead(status, { "content-type": "application/json" }).end(body === undefined ? undefined : JSON.stringify(body));
    if (req.headers["x-api-key"] !== PDNS_KEY) return send(401, { error: "Unauthorized" });
    const m = /^\/api\/v1\/servers\/localhost\/zones(?:\/([^/]+))?$/.exec(req.url ?? "");
    if (!m) return send(404, { error: "Not Found" });
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const id = m[1] ? decodeURIComponent(m[1]) : null;
      if (req.method === "POST" && !id) {
        const z = JSON.parse(raw) as { name: string; nameservers: string[]; rrsets: { name: string; type: string; records: { content: string }[] }[] };
        if (pdnsZones.has(z.name)) return send(409, { error: "Conflict" });
        const rrsets = [...z.rrsets, { name: z.name, type: "NS", records: z.nameservers.map((content) => ({ content })) }, { name: z.name, type: "SOA", records: [{ content: "x" }] }];
        pdnsZones.set(z.name, { ...z, rrsets });
        return send(201, pdnsZones.get(z.name));
      }
      if (id && req.method === "GET") return pdnsZones.has(id) ? send(200, pdnsZones.get(id)) : send(404, { error: "Not Found" });
      if (id && req.method === "DELETE") return pdnsZones.delete(id) ? send(204) : send(404, { error: "Not Found" });
      send(405, { error: "Method Not Allowed" });
    });
  });
  await new Promise<void>((r) => pdns.listen(0, "127.0.0.1", () => r()));
  pdnsUrl = `http://127.0.0.1:${(pdns.address() as { port: number }).port}`;
});
afterAll(() => new Promise<void>((r) => pdns.close(() => r())));

let app: NestExpressApplication | undefined;
let base = "";
beforeEach(async () => {
  await resetDb();
  dnsTxt.clear();
  dnsA.clear();
  dnsNs.clear();
  pdnsZones.clear();
  const withHosting = { ...config, dnsHosting: { apiUrl: pdnsUrl, apiKey: PDNS_KEY, nameservers: ["ns1.localhost.test", "ns2.localhost.test"] } };
  ({ app, base } = await listenFetchable(() => createApp(withHosting, { dnsResolver: dns })));
});
afterEach(async () => {
  await app?.close();
  app = undefined;
});
afterAll(() => prisma.$disconnect());

const cookieOf = async (userId: string) => {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return `sb_session=${await sessions.sign({ userId: u.id, authVersion: u.authVersion })}`;
};

async function storeWithSubdomain(label: string) {
  const owner = await makeUser();
  const store = await makeStore(owner.id, `فروشگاه ${label}`);
  await prisma.domain.create({ data: { storeId: store.id, kind: "SUBDOMAIN", host: label, verifiedAt: new Date() } });
  return { storeId: store.id, ownerId: owner.id, cookie: await cookieOf(owner.id) };
}

async function call(cookie: string, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const r = await fetch(`${base}/api${path}`, {
    method,
    headers: { origin: PLATFORM, cookie, ...(body !== undefined ? { "content-type": "application/json" } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  return { status: r.status, json: (text ? JSON.parse(text) : null) as any };
}
const get = (path: string, headers: Record<string, string> = {}) => fetch(`${base}/api${path}`, { headers });
const pointToUs = (host: string, token: string) => {
  dnsTxt.set(`_storebuilder.${host}`, [`storebuilder-verify=${token}`]);
  dnsA.set(host, [SERVER_IP]);
};

describe("custom domains: add, verify, use, remove", () => {
  it("pending until both DNS records pass; then the edge, Caddy's ask, the CSRF guard and the payment return all use it", async () => {
    const s = await storeWithSubdomain("shop");
    const empty = await call(s.cookie, "GET", `/stores/${s.storeId}/domain`);
    expect(storeDomainStateDto.parse(empty.json)).toEqual({ subdomainHost: "shop.localhost:3000", custom: null, canonicalOrigin: "http://shop.localhost:3000", nameservers: ["ns1.localhost.test", "ns2.localhost.test"] });

    const added = await call(s.cookie, "PUT", `/stores/${s.storeId}/domain/custom`, { host: "Shop.Example.IR" });
    expect(added.status).toBe(200);
    storeDomainStateDto.parse(added.json);
    expect(added.json.custom).toMatchObject({ host: "shop.example.ir", status: "pending", verify: { name: "_storebuilder.shop.example.ir" }, routing: { cnameTarget: "shop.localhost", ips: [SERVER_IP] } });
    const token = (await prisma.domain.findFirstOrThrow({ where: { kind: "CUSTOM" } })).verifyToken!;
    expect(added.json.custom.verify.value).toBe(`storebuilder-verify=${token}`);
    expect(token.length).toBeGreaterThanOrEqual(16);

    // not yet active: nothing routes, Caddy is refused, the store's shoppers cannot post from it
    expect((await get("/public/hosts/shop.example.ir")).status).toBe(404);
    expect((await get("/internal/tls/ask?domain=shop.example.ir")).status).toBe(404);
    const cartFromCustom = (origin: string) => fetch(`${base}/api/public/stores/shop/cart/items`, { method: "POST", headers: { origin, "content-type": "application/json" }, body: "{}" });
    expect((await cartFromCustom("http://shop.example.ir")).status).toBe(403);

    expect((await call(s.cookie, "POST", `/stores/${s.storeId}/domain/custom/check`)).json.custom).toMatchObject({ status: "pending", problem: "txt_missing" });
    dnsTxt.set("_storebuilder.shop.example.ir", [`storebuilder-verify=${token}`]);
    dnsA.set("shop.example.ir", ["10.0.0.1"]);
    expect((await call(s.cookie, "POST", `/stores/${s.storeId}/domain/custom/check`)).json.custom).toMatchObject({ status: "pending", problem: "not_pointing" });
    dnsA.set("shop.example.ir", [SERVER_IP]);
    const active = await call(s.cookie, "POST", `/stores/${s.storeId}/domain/custom/check`);
    expect(active.json).toMatchObject({ custom: { status: "active", problem: null }, canonicalOrigin: "http://shop.example.ir:3000" }); // tests run the platform on a port; production roots have none

    // the edge maps the host to the store's label; the subdomain's canonical host is the custom domain
    expect(await (await get("/public/hosts/shop.example.ir")).json()).toEqual({ label: "shop", canonicalHost: "shop.example.ir:3000" });
    expect(await (await get("/public/stores/shop/canonical-host")).json()).toEqual({ host: "shop.example.ir:3000" });
    expect((await get("/public/stores/nope/canonical-host")).status).toBe(200); // an unknown label answers its would-be subdomain (no store data)

    // Caddy may obtain a certificate; never through the edge (X-Forwarded-For), never for other names
    expect((await get("/internal/tls/ask?domain=shop.example.ir")).status).toBe(200);
    expect((await get("/internal/tls/ask?domain=shop.example.ir", { "x-forwarded-for": "1.2.3.4" })).status).toBe(404);
    expect((await get("/internal/tls/ask?domain=evil.example.ir")).status).toBe(404);
    expect((await get("/internal/tls/ask")).status).toBe(404);
    // the platform's own names and existing store subdomains (DNS-only servers ask for every name); never an unknown label or deeper name
    for (const ok of ["localhost", "www.localhost", "media.localhost", "shop.localhost"]) expect((await get(`/internal/tls/ask?domain=${ok}`)).status, ok).toBe(200);
    for (const no of ["nostore.localhost", "a.shop.localhost", "localhost.evil.ir"]) expect((await get(`/internal/tls/ask?domain=${no}`)).status, no).toBe(404);

    // shoppers may now post from the custom domain (the store is not live: 404 from the route, not 403 from the guard)
    expect((await cartFromCustom("http://shop.example.ir:3000")).status).not.toBe(403);
    expect((await cartFromCustom("http://other.example.ir")).status).toBe(403);

    // the payment return address registered at the gateway is the custom domain
    const pay = await call(s.cookie, "GET", `/stores/${s.storeId}/payment-settings`);
    expect(pay.status).toBe(200);
    for (const g of pay.json.gateways) expect(g.callbackUrl).toMatch(/^http:\/\/shop\.example\.ir:3000\/checkout\/payment\/return/);

    // audited: added and verified, each once
    const actions = (await prisma.auditEvent.findMany({ where: { storeId: s.storeId }, orderBy: { createdAt: "asc" } })).map((e) => e.action);
    expect(actions.filter((a) => a.startsWith("domain."))).toEqual(["domain.custom_added", "domain.custom_verified"]);

    // removal: the subdomain is canonical again at once (this instance forgets its cache), Caddy is refused again
    const removed = await call(s.cookie, "POST", `/stores/${s.storeId}/domain/custom/delete`);
    expect(removed.json).toMatchObject({ custom: null, canonicalOrigin: "http://shop.localhost:3000" });
    expect((await get("/public/hosts/shop.example.ir")).status).toBe(404);
    expect(await (await get("/public/stores/shop/canonical-host")).json()).toEqual({ host: "shop.localhost:3000" });
    expect((await get("/internal/tls/ask?domain=shop.example.ir")).status).toBe(404);
  });

  it("refuses: no subdomain yet, invalid or platform hosts, a second domain, another store's domain; a stale unverified claim is released", async () => {
    const a = await storeWithSubdomain("alpha");
    const b = await storeWithSubdomain("beta");
    const noSub = await makeStore(a.ownerId, "بی‌زیردامنه");
    const put = (s: { cookie: string }, storeId: string, host: string) => call(s.cookie, "PUT", `/stores/${storeId}/domain/custom`, { host });

    expect((await put(a, noSub.id, "x.example.ir")).status).toBe(422); // SubdomainRequiredError (the same as publishing without one)
    expect((await put(a, a.storeId, "not a domain")).status).toBe(400);
    expect((await put(a, a.storeId, "beta.localhost")).status).toBe(400);
    expect((await put(a, a.storeId, "95.38.176.68")).status).toBe(400);
    expect((await put(a, a.storeId, "a.example.ir")).status).toBe(200);
    expect((await put(a, a.storeId, "b.example.ir")).status).toBe(409); // one per store
    expect((await put(b, b.storeId, "a.example.ir")).status).toBe(409); // alpha's (recent) claim

    // an unverified claim older than 72 hours no longer blocks the real owner
    await prisma.domain.updateMany({ where: { kind: "CUSTOM", host: "a.example.ir" }, data: { createdAt: new Date(Date.now() - 73 * 3600_000) } });
    expect((await put(b, b.storeId, "a.example.ir")).status).toBe(200);
    expect((await call(a.cookie, "GET", `/stores/${a.storeId}/domain`)).json.custom).toBeNull();
    const released = await prisma.auditEvent.findFirst({ where: { storeId: a.storeId, action: "domain.custom_removed" } });
    expect(released?.metadata).toMatchObject({ host: "a.example.ir", reason: "stale_claim" });

    // a VERIFIED domain is never taken over, however old
    const tok = (await prisma.domain.findFirstOrThrow({ where: { kind: "CUSTOM", host: "a.example.ir" } })).verifyToken!;
    pointToUs("a.example.ir", tok);
    await call(b.cookie, "POST", `/stores/${b.storeId}/domain/custom/check`);
    await prisma.domain.updateMany({ where: { kind: "CUSTOM", host: "a.example.ir" }, data: { createdAt: new Date(Date.now() - 400 * 24 * 3600_000) } });
    expect((await put(a, a.storeId, "a.example.ir")).status).toBe(409);
  });

  it("two stores adding the same domain at the same moment: exactly one gets it", async () => {
    const a = await storeWithSubdomain("one");
    const b = await storeWithSubdomain("two");
    const [r1, r2] = await Promise.all([
      call(a.cookie, "PUT", `/stores/${a.storeId}/domain/custom`, { host: "race.example.ir" }),
      call(b.cookie, "PUT", `/stores/${b.storeId}/domain/custom`, { host: "race.example.ir" }),
    ]);
    expect([r1.status, r2.status].sort()).toEqual([200, 409]);
    expect(await prisma.domain.count({ where: { kind: "CUSTOM", host: "race.example.ir" } })).toBe(1);
  });

  it("only members with domain.manage; other stores' members get the same 404 as a missing store; the database keeps one per store", async () => {
    const s = await storeWithSubdomain("shop");
    const operator = await makeUser();
    await prisma.storeMember.create({ data: { storeId: s.storeId, userId: operator.id, role: "OPERATOR" } });
    const stranger = await storeWithSubdomain("other");
    expect((await call(await cookieOf(operator.id), "PUT", `/stores/${s.storeId}/domain/custom`, { host: "x.example.ir" })).status).toBe(403);
    expect((await call(stranger.cookie, "GET", `/stores/${s.storeId}/domain`)).status).toBe(404);
    expect((await call("", "GET", `/stores/${s.storeId}/domain`)).status).toBe(401);
    expect((await call(s.cookie, "PUT", `/stores/${s.storeId}/domain/custom`, { host: "x.example.ir" }, { origin: "http://evil.example" })).status).toBe(403);

    await call(s.cookie, "PUT", `/stores/${s.storeId}/domain/custom`, { host: "x.example.ir" });
    await expect(prisma.domain.create({ data: { storeId: s.storeId, kind: "CUSTOM", host: "y.example.ir", verifyToken: "token_0123456789abcdef" } })).rejects.toThrow();
    await expect(prisma.domain.create({ data: { storeId: stranger.storeId, kind: "CUSTOM", host: "Bad Host", verifyToken: "token_0123456789abcdef" } })).rejects.toThrow();
  });

  it("nameservers: the zone is created on our DNS (PowerDNS API), activates on delegation, serves www, and is deleted with the domain", async () => {
    const s = await storeWithSubdomain("coffee");
    dnsTxt.set("koorowshcoffee.ir", ["v=spf1 include:mailhost.net ~all"]);
    const added = await call(s.cookie, "PUT", `/stores/${s.storeId}/domain/custom`, { host: "KoorowshCoffee.ir", mode: "nameservers" });
    expect(added.status).toBe(200);
    storeDomainStateDto.parse(added.json);
    expect(added.json).toMatchObject({ nameservers: ["ns1.localhost.test", "ns2.localhost.test"], custom: { host: "koorowshcoffee.ir", mode: "nameservers", status: "pending" } });
    expect(added.json.custom.zone.records).toEqual([
      { name: "@", type: "A", content: SERVER_IP },
      { name: "@", type: "MX", content: "10 mx.mailhost.net." },
      { name: "@", type: "TXT", content: '"v=spf1 include:mailhost.net ~all"' },
      { name: "www", type: "A", content: SERVER_IP },
    ]);
    expect((await prisma.domain.findFirstOrThrow({ where: { kind: "CUSTOM" } })).dnsMode).toBe("NAMESERVERS");
    // a subdomain cannot be delegated
    const other = await storeWithSubdomain("other");
    expect((await call(other.cookie, "PUT", `/stores/${other.storeId}/domain/custom`, { host: "shop.example.ir", mode: "nameservers" })).status).toBe(400);

    expect((await call(s.cookie, "POST", `/stores/${s.storeId}/domain/custom/check`)).json.custom).toMatchObject({ status: "pending", problem: "ns_missing" });
    dnsNs.set("koorowshcoffee.ir", ["ns1.localhost.test", "ns2.localhost.test"]);
    expect((await call(s.cookie, "POST", `/stores/${s.storeId}/domain/custom/check`)).json.custom).toMatchObject({ status: "active", problem: null });
    for (const h of ["koorowshcoffee.ir", "www.koorowshcoffee.ir"]) {
      expect(await (await get(`/public/hosts/${h}`)).json(), h).toEqual({ label: "coffee", canonicalHost: "koorowshcoffee.ir:3000" });
      expect((await get(`/internal/tls/ask?domain=${h}`)).status, h).toBe(200);
    }

    expect((await call(s.cookie, "POST", `/stores/${s.storeId}/domain/custom/delete`)).json.custom).toBeNull();
    expect(pdnsZones.size).toBe(0);
    expect((await get("/public/hosts/www.koorowshcoffee.ir")).status).toBe(404);

    // the nameservers still point at us (dangling): another store cannot take the domain; the store that held it can
    const taker = await call(other.cookie, "PUT", `/stores/${other.storeId}/domain/custom`, { host: "koorowshcoffee.ir", mode: "nameservers" });
    expect(taker.status).toBe(400);
    expect(pdnsZones.size).toBe(0);
    expect((await call(s.cookie, "PUT", `/stores/${s.storeId}/domain/custom`, { host: "koorowshcoffee.ir", mode: "nameservers" })).status).toBe(200);
  });

  it("nameservers: www is never served for a domain connected with records", async () => {
    const s = await storeWithSubdomain("shop");
    await call(s.cookie, "PUT", `/stores/${s.storeId}/domain/custom`, { host: "example.ir" });
    await prisma.domain.updateMany({ where: { kind: "CUSTOM" }, data: { verifiedAt: new Date() } });
    expect((await get("/public/hosts/example.ir")).status).toBe(200);
    expect((await get("/public/hosts/www.example.ir")).status).toBe(404);
  });
});
