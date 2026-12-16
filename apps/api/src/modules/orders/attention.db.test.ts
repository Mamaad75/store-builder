import { createHash, randomBytes } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { abandonedCartListDto, storeAttentionDto } from "@store-builder/shared/api/schemas";
import { createApp } from "../../app.js";
import { TokenService } from "../../auth/token.js";
import { listenFetchable, testConfig } from "../../__tests__/helpers.js";
import { makeStore, makeUser, prisma, resetDb } from "../../test/db-helpers.js";

/**
 * The menu badges and the abandoned-cart list on real PostgreSQL, over HTTP: GET /api/stores/:storeId/attention and /abandoned-carts.
 * A cart is abandoned when it has products and nobody touched it (the cart or a line) for an hour, within the last 7 days. Another
 * store's carts and orders never show up; an operator is refused (the list carries shoppers' names and phones).
 */
const PLATFORM = "http://localhost:3000";
const config = { ...testConfig, databaseUrl: process.env.DATABASE_URL!, trustProxyHops: 1 };
const sessions = new TokenService(config.authSecret, config.sessionMaxAgeSeconds);

let app: NestExpressApplication | undefined;
let base = "";
beforeEach(async () => {
  await resetDb();
  ({ app, base } = await listenFetchable(() => createApp(config)));
});
afterEach(async () => {
  await app?.close();
  app = undefined;
});
afterAll(() => prisma.$disconnect());

async function sessionOf(userId: string) {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return `sb_session=${await sessions.sign({ userId: u.id, authVersion: u.authVersion })}`;
}
async function get(cookie: string, path: string) {
  const r = await fetch(`${base}/api${path}`, { headers: { origin: PLATFORM, cookie } });
  const t = await r.text();
  return { status: r.status, json: (t ? JSON.parse(t) : null) as any };
}

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000);
let n = 0;
async function product(storeId: string, name: string, price: number, status: "ACTIVE" | "DRAFT" = "ACTIVE") {
  return prisma.product.create({ data: { storeId, name, slug: `p-${++n}`, searchKey: name, price, stockQuantity: 10, status } });
}
/** A cart whose cart row and lines were last touched `minutes` ago (set after the writes: @updatedAt would bump them). */
async function cart(storeId: string, minutes: number, lines: { productId: string; variantId?: string; quantity: number }[], customerId?: string) {
  const c = await prisma.cart.create({ data: { storeId, tokenHash: createHash("sha256").update(randomBytes(16)).digest("hex"), customerId } });
  for (const l of lines) await prisma.cartItem.create({ data: { storeId, cartId: c.id, productId: l.productId, variantId: l.variantId, lineKey: `${l.productId}|${l.variantId ?? "-"}`, quantity: l.quantity } });
  const at = ago(minutes);
  await prisma.$executeRaw`UPDATE "Cart" SET "updatedAt" = ${at}, "createdAt" = ${at} WHERE id = ${c.id}`;
  await prisma.$executeRaw`UPDATE "CartItem" SET "updatedAt" = ${at} WHERE "cartId" = ${c.id}`;
  return c.id;
}
async function placed(storeId: string, number: number, status = "PLACED") {
  await prisma.order.create({
    data: {
      storeId, number, status: status as any, paymentMethod: "COD",
      requestKey: `at-${randomBytes(8).toString("hex")}`, accessTokenHash: createHash("sha256").update(randomBytes(16)).digest("hex"),
      recipientName: "مریم", phone: "+989121234567", province: "tehran", city: "تهران", addressLine: "خیابان ولیعصر", postalCode: "1384567891",
      shippingName: "پیک", shippingKind: "FLAT", shippingCost: 0n, subtotal: 1000n, total: 1000n, itemCount: 1,
    },
  });
}

describe("menu badges and abandoned carts", () => {
  it("counts new orders and abandoned carts; lists the carts with the shopper (when signed in), lines and current prices", async () => {
    const owner = await makeUser();
    const a = await makeStore(owner.id, "فروشگاه الف");
    const other = await makeStore((await makeUser()).id, "فروشگاه ب");
    const coffee = await product(a.id, "قهوه اسپرسو", 450_000);
    const tea = await product(a.id, "چای", 120_000, "DRAFT");
    const shirt = await product(a.id, "تی‌شرت", 300_000);
    const red = await prisma.productVariant.create({ data: { storeId: a.id, productId: shirt.id, options: [{ name: "رنگ", value: "قرمز" }, { name: "سایز", value: "L" }], optionsKey: '[["رنگ","قرمز"],["سایز","L"]]', price: 320_000, stockQuantity: 3, position: 0 } });
    const customer = await prisma.customer.create({ data: { storeId: a.id, phone: "+989121112233", name: "سارا رضایی" } });

    const guest = await cart(a.id, 90, [{ productId: coffee.id, quantity: 2 }, { productId: tea.id, quantity: 1 }]); // abandoned
    const signedIn = await cart(a.id, 60 * 24 * 2, [{ productId: shirt.id, variantId: red.id, quantity: 1 }], customer.id); // abandoned, 2 days
    await cart(a.id, 20, [{ productId: coffee.id, quantity: 1 }]); //                   still shopping (under an hour)
    await cart(a.id, 60 * 24 * 8, [{ productId: coffee.id, quantity: 1 }]); //          older than the week
    await cart(a.id, 120, []); //                                                       empty (an order emptied it)
    const otherP = await product(other.id, "محصول ب", 1);
    await cart(other.id, 120, [{ productId: otherP.id, quantity: 5 }]); //               another store
    // a line touched 10 minutes ago keeps an old cart "still shopping"
    const touched = await cart(a.id, 300, [{ productId: coffee.id, quantity: 1 }]);
    await prisma.$executeRaw`UPDATE "CartItem" SET "updatedAt" = ${ago(10)} WHERE "cartId" = ${touched}`;

    await placed(a.id, 1);
    await placed(a.id, 2);
    await placed(a.id, 3, "CONFIRMED");
    await placed(other.id, 1);

    const cookie = await sessionOf(owner.id);
    const att = await get(cookie, `/stores/${a.id}/attention`);
    expect(att.status).toBe(200);
    expect(storeAttentionDto.parse(att.json)).toEqual({ newOrders: 2, receiptsToReview: 0, abandonedCarts: 2 });

    const list = await get(cookie, `/stores/${a.id}/abandoned-carts`);
    expect(list.status).toBe(200);
    abandonedCartListDto.parse(list.json); // the documented contract
    expect(list.json).toMatchObject({ windowDays: 7, afterMinutes: 60, total: 2, withContact: 1, totalValue: 2 * 450_000 + 120_000 + 320_000 });
    expect(list.json.carts.map((c: any) => c.id)).toEqual([guest, signedIn]); // most recent first
    expect(list.json.carts[0]).toMatchObject({
      customer: null,
      itemCount: 3,
      subtotal: 1_020_000,
      lines: [
        { productId: coffee.id, name: "قهوه اسپرسو", variant: null, quantity: 2, unitPrice: 450_000, available: true },
        { productId: tea.id, name: "چای", variant: null, quantity: 1, unitPrice: 120_000, available: false },
      ],
    });
    expect(list.json.carts[1]).toMatchObject({
      customer: { id: customer.id, name: "سارا رضایی", phone: "+989121112233" },
      lines: [{ name: "تی‌شرت", variant: "رنگ: قرمز، سایز: L", unitPrice: 320_000 }],
    });
    expect(JSON.stringify(list.json)).not.toContain("tokenHash");
  });

  it("roles: a manager reads both; an operator gets 403; another store's owner 404; signed out 401", async () => {
    const owner = await makeUser();
    const a = await makeStore(owner.id);
    const manager = await makeUser();
    const operator = await makeUser();
    await prisma.storeMember.createMany({ data: [{ storeId: a.id, userId: manager.id, role: "MANAGER" }, { storeId: a.id, userId: operator.id, role: "OPERATOR" }] });
    const stranger = await makeUser();
    await makeStore(stranger.id);
    for (const path of [`/stores/${a.id}/attention`, `/stores/${a.id}/abandoned-carts`]) {
      expect((await get(await sessionOf(manager.id), path)).status, path).toBe(200);
      expect((await get(await sessionOf(operator.id), path)).status, path).toBe(403);
      expect((await get(await sessionOf(stranger.id), path)).status, path).toBe(404);
      expect((await get("", path)).status, path).toBe(401);
    }
  });
});
