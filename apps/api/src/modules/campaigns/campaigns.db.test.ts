import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { campaignDto, checkoutSummaryDto, placedOrderDto, publicWheelDto, spinResultDto, storeWheelDto } from "@store-builder/shared/api/schemas";
import { makeStorefront, PRODUCT_A } from "@store-builder/shared/testing/storefront-fixtures";
import type { StorefrontProduct } from "@store-builder/shared/templates/storefront-data";
import { createApp } from "../../app.js";
import { TokenService } from "../../auth/token.js";
import { listenFetchable, testConfig } from "../../__tests__/helpers.js";
import { makeStore, makeUser, prisma, resetDb } from "../../test/db-helpers.js";
import { clearDealCache } from "../publishing/publishing.api.js";

/**
 * Seasonal campaigns on real PostgreSQL, over HTTP: a flash deal changes the price on the storefront, in the checkout summary and on the
 * order, and only while it runs; the wheel lets a signed-in customer spin once per round and its prize code works only for its winner.
 */
const PLATFORM = "http://localhost:3000";
const config = { ...testConfig, databaseUrl: process.env.DATABASE_URL!, trustProxyHops: 1 };
const sessions = new TokenService(config.authSecret, config.sessionMaxAgeSeconds);
let app: NestExpressApplication | undefined;
let base = "";

beforeEach(async () => {
  await resetDb();
  clearDealCache();
  ({ app, base } = await listenFetchable(() => createApp(config)));
});
afterEach(async () => {
  await app?.close();
  app = undefined;
});
afterAll(() => prisma.$disconnect());

let keyN = 0;
const requestKey = () => `cmp-${Date.now()}-${++keyN}`.padEnd(20, "x");
const address = (phone = "09123456789") => ({ recipientName: "علی رضایی", phone, province: "tehran", city: "تهران", line: "خیابان آزادی، کوچه‌ی ۱۲، پلاک ۳", postalCode: "1384567891" });
const h = (n: number) => new Date(Date.now() + n * 3600_000).toISOString();

async function liveStore(label = "shop") {
  const owner = await makeUser();
  const store = await makeStore(owner.id, `فروشگاه ${label}`);
  const tea = await prisma.product.create({ data: { storeId: store.id, name: "چای", slug: `tea-${label}`, searchKey: "چای", price: 1, stockQuantity: 50, status: "ACTIVE" } });
  const cup = await prisma.product.create({ data: { storeId: store.id, name: "فنجان", slug: `cup-${label}`, searchKey: "فنجان", price: 1, stockQuantity: 50, status: "ACTIVE" } });
  const products: StorefrontProduct[] = [
    { ...PRODUCT_A, id: tea.id, slug: tea.slug, name: "چای", price: 100_000, stockQuantity: 50, categoryId: null },
    { ...PRODUCT_A, id: cup.id, slug: cup.slug, name: "فنجان", price: 50_000, stockQuantity: 50, categoryId: null },
  ];
  const version = await prisma.storeVersion.create({ data: { storeId: store.id, number: 1, draftRevision: 1, snapshot: makeStorefront({ products, categories: [] }) as never } });
  await prisma.store.update({ where: { id: store.id }, data: { status: "PUBLISHED", publishedVersionId: version.id, publishedAt: new Date() } });
  await prisma.domain.create({ data: { storeId: store.id, kind: "SUBDOMAIN", host: label, verifiedAt: new Date() } });
  const method = await prisma.shippingMethod.create({ data: { storeId: store.id, name: "پیک", kind: "FLAT", price: 30_000, codEnabled: true, codFee: 0 } });
  const u = await prisma.user.findUniqueOrThrow({ where: { id: owner.id } });
  return { storeId: store.id, tea: tea.id, cup: cup.id, method: method.id, ownerId: owner.id, merchant: `sb_session=${await sessions.sign({ userId: u.id, authVersion: u.authVersion })}` };
}

function shopper(label = "shop") {
  const jar: string[] = [];
  return async (m: string, path: string, body?: unknown) => {
    const r = await fetch(`${base}/api/public/stores/${label}${path}`, {
      method: m,
      headers: { origin: `http://${label}.localhost:3000`, "content-type": "application/json", ...(jar.length ? { cookie: jar.join("; ") } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const c of r.headers.getSetCookie()) jar.push(c.split(";")[0]!);
    const t = await r.text();
    return { status: r.status, json: (t ? JSON.parse(t) : null) as any };
  };
}
async function call(cookie: string, method: string, path: string, body?: unknown) {
  const r = await fetch(`${base}/api${path}`, { method, headers: { origin: PLATFORM, cookie, ...(body !== undefined ? { "content-type": "application/json" } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text();
  return { status: r.status, json: (t ? JSON.parse(t) : null) as any };
}
const storefront = async (label = "shop") => (await (await fetch(`${base}/api/public/stores/${label}`)).json()) as any;

describe("flash deals", () => {
  it("while a campaign runs, the storefront, the checkout summary and the order use the deal price; it ends at once", async () => {
    const s = await liveStore();
    const created = await call(s.merchant, "POST", `/stores/${s.storeId}/campaigns`, { title: "یلدا", occasion: "YALDA", startsAt: h(-1), endsAt: h(5), items: [{ productId: s.tea, percent: 20 }] });
    expect(created.status).toBe(201);
    expect(campaignDto.parse(created.json)).toMatchObject({ state: "running", items: [{ productId: s.tea, percent: 20, name: "چای" }] });

    const data = (await storefront()).data;
    const tea = data.products.find((p: any) => p.id === s.tea);
    const cup = data.products.find((p: any) => p.id === s.cup);
    expect(tea).toMatchObject({ price: 80_000, compareAtPrice: 100_000, deal: { percent: 20, title: "یلدا", occasion: "YALDA", endsAt: created.json.endsAt } });
    expect(cup.price).toBe(50_000);
    expect(cup.deal).toBeUndefined();

    const shop = shopper();
    await shop("POST", "/cart/items", { productId: s.tea, quantity: 2 });
    const q = checkoutSummaryDto.parse((await shop("POST", "/checkout/quote", { address: address(), shippingMethodId: s.method, cashOnDelivery: true })).json);
    expect([q.subtotal, q.total]).toEqual([160_000, 190_000]);
    const placed = placedOrderDto.parse((await shop("POST", "/checkout/orders", { requestKey: requestKey(), address: address(), shippingMethodId: s.method, paymentMethod: "COD" })).json);
    expect(placed.order).toMatchObject({ subtotal: 160_000 });
    expect((await prisma.orderItem.findFirstOrThrow({ where: { orderId: placed.order.id } })).unitPrice).toBe(80_000);

    // the merchant ends it now: back to the normal price without waiting for any cache
    const ended = await call(s.merchant, "PUT", `/stores/${s.storeId}/campaigns/${created.json.id}`, { title: "یلدا", occasion: "YALDA", startsAt: h(-2), endsAt: h(-1), items: [{ productId: s.tea, percent: 20 }] });
    expect(ended.json.state).toBe("ended");
    const after = (await storefront()).data.products.find((p: any) => p.id === s.tea);
    expect(after.price).toBe(100_000);
    expect(after.deal).toBeUndefined();
  });

  it("scheduled and switched-off campaigns change nothing; another store's product, bad percents and roles are refused", async () => {
    const s = await liveStore();
    const other = await liveStore("other");
    const post = (body: unknown) => call(s.merchant, "POST", `/stores/${s.storeId}/campaigns`, body);
    expect((await post({ title: "بعداً", occasion: "NOWRUZ", startsAt: h(2), endsAt: h(5), items: [{ productId: s.tea, percent: 30 }] })).json.state).toBe("scheduled");
    expect((await post({ title: "خاموش", occasion: "GENERAL", startsAt: h(-1), endsAt: h(5), active: false, items: [{ productId: s.tea, percent: 30 }] })).json.state).toBe("off");
    expect((await storefront()).data.products.find((p: any) => p.id === s.tea).price).toBe(100_000);

    const foreign = await post({ title: "نفوذ", occasion: "GENERAL", startsAt: h(-1), endsAt: h(5), items: [{ productId: other.tea, percent: 50 }] });
    expect(foreign.status).toBe(400);
    expect((await storefront("other")).data.products.find((p: any) => p.id === other.tea).price).toBe(100_000);
    expect((await post({ title: "زیاد", occasion: "GENERAL", startsAt: h(-1), endsAt: h(5), items: [{ productId: s.tea, percent: 95 }] })).status).toBe(400);

    const operator = await makeUser();
    await prisma.storeMember.create({ data: { storeId: s.storeId, userId: operator.id, role: "OPERATOR" } });
    const op = `sb_session=${await sessions.sign({ userId: operator.id, authVersion: 0 })}`;
    expect((await call(op, "GET", `/stores/${s.storeId}/campaigns`)).status).toBe(403);
    expect((await call(other.merchant, "GET", `/stores/${s.storeId}/campaigns`)).status).toBe(404);
    expect((await call(other.merchant, "POST", `/stores/${s.storeId}/campaigns/x/delete`)).status).toBe(404);
  });
});

describe("prize wheel", () => {
  // one slice always wins (the others have no chance), so the draw is deterministic
  const wheel = (over: object = {}) => ({
    title: "گردونهٔ یلدا", occasion: "YALDA", codeValidDays: 2,
    segments: [{ label: "۱۰٪ تخفیف", prize: "PERCENT", value: 10, weight: 100 }, { label: "پوچ", prize: "NONE", weight: 0 }, { label: "ارسال رایگان", prize: "FREE_SHIPPING", weight: 0 }],
    ...over,
  });

  it("a signed-in customer spins once per round; the code is theirs alone and single-use; the merchant sees the spins", async () => {
    const s = await liveStore();
    expect((await shopper()("GET", "/wheel")).json).toEqual({ wheel: null });
    const saved = await call(s.merchant, "PUT", `/stores/${s.storeId}/wheel`, wheel());
    expect(saved.status).toBe(200);
    expect(storeWheelDto.parse(saved.json)).toMatchObject({ open: true, stats: { spins: 0 } });

    const guest = shopper();
    const g = publicWheelDto.parse((await guest("GET", "/wheel")).json);
    expect(g.wheel).toMatchObject({ title: "گردونهٔ یلدا", signedIn: false, mine: null, codeValidDays: 2 });
    expect(JSON.stringify(g)).not.toMatch(/weight/);
    expect((await guest("POST", "/wheel/spin")).status).toBe(401);

    const a = shopper();
    await a("POST", "/customer/register", { phone: "09121112233", name: "سارا", password: "a-good-password" });
    const spun = await a("POST", "/wheel/spin");
    expect(spun.status).toBe(200);
    const won = spinResultDto.parse(spun.json);
    expect(won).toMatchObject({ segment: 0, prize: "PERCENT", value: 10, code: expect.stringMatching(/^WIN[A-Z2-9]{7}$/) });
    expect(Date.parse(won.expiresAt!) - Date.now()).toBeGreaterThan(47 * 3600_000);
    const again = await a("POST", "/wheel/spin");
    expect([again.status, again.json.errorName]).toEqual([409, "WheelAlreadySpunError"]);
    expect((await a("GET", "/wheel")).json.wheel.mine).toEqual(won);

    // not in the merchant's discount list; on the wheel page with the winner
    expect((await call(s.merchant, "GET", `/stores/${s.storeId}/discounts`)).json).toEqual([]);
    const w = storeWheelDto.parse((await call(s.merchant, "GET", `/stores/${s.storeId}/wheel`)).json);
    expect(w.stats).toEqual({ spins: 1, won: 1, used: 0 });
    expect(w.recent[0]).toMatchObject({ code: won.code, customer: { name: "سارا", phone: "+989121112233" }, used: false });

    // someone else (signed in or a guest) cannot use it
    const b = shopper();
    await b("POST", "/customer/register", { phone: "09124445566", name: "رضا", password: "a-good-password" });
    for (const who of [b, guest]) {
      await who("POST", "/cart/items", { productId: s.tea, quantity: 1 });
      const q = await who("POST", "/checkout/quote", { address: address("09124445566"), shippingMethodId: s.method, cashOnDelivery: true, discountCode: won.code });
      expect(q.json.discountError?.reason).toBe("not_yours");
    }
    // the winner uses it once
    await a("POST", "/cart/items", { productId: s.tea, quantity: 1 });
    const placed = await a("POST", "/checkout/orders", { requestKey: requestKey(), address: address("09121112233"), shippingMethodId: s.method, paymentMethod: "COD", discountCode: won.code });
    expect([placed.status, placed.json.order?.discountAmount]).toEqual([201, 10_000]);
    expect((await call(s.merchant, "GET", `/stores/${s.storeId}/wheel`)).json.stats.used).toBe(1);
    await a("POST", "/cart/items", { productId: s.tea, quantity: 1 });
    const second = await a("POST", "/checkout/quote", { address: address("09121112233"), shippingMethodId: s.method, cashOnDelivery: true, discountCode: won.code });
    expect(second.json.discountError?.reason).toBe("exhausted");

    // a new round: everyone may spin again
    expect((await call(s.merchant, "POST", `/stores/${s.storeId}/wheel/new-round`)).json.wheel.round).toBe(2);
    expect((await a("GET", "/wheel")).json.wheel.mine).toBeNull();
    expect((await a("POST", "/wheel/spin")).status).toBe(200);
  });

  it("two spins at once give one prize; a closed wheel cannot be spun; an empty slice issues no code", async () => {
    const s = await liveStore();
    await call(s.merchant, "PUT", `/stores/${s.storeId}/wheel`, wheel());
    const a = shopper();
    await a("POST", "/customer/register", { phone: "09121112233", name: "سارا", password: "a-good-password" });
    const both = await Promise.all([a("POST", "/wheel/spin"), a("POST", "/wheel/spin")]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await prisma.discount.count({ where: { storeId: s.storeId, source: "WHEEL" } })).toBe(1);

    await call(s.merchant, "PUT", `/stores/${s.storeId}/wheel`, wheel({ active: false }));
    expect((await a("GET", "/wheel")).json).toEqual({ wheel: null });
    await call(s.merchant, "POST", `/stores/${s.storeId}/wheel/new-round`);
    expect((await a("POST", "/wheel/spin")).json.errorName).toBe("WheelClosedError");

    await call(s.merchant, "PUT", `/stores/${s.storeId}/wheel`, wheel({ segments: [{ label: "پوچ", prize: "NONE", weight: 1 }, { label: "الف", prize: "FIXED", value: 5000, weight: 0 }, { label: "ب", prize: "FREE_SHIPPING", weight: 0 }] }));
    const empty = await a("POST", "/wheel/spin");
    expect(empty.json).toMatchObject({ prize: "NONE", code: null, expiresAt: null });
    expect(await prisma.discount.count({ where: { storeId: s.storeId, source: "WHEEL" } })).toBe(1);
  });
});
