import { generateKeyPairSync, sign } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { createApp } from "../../app.js";
import { listenFetchable, testConfig } from "../../__tests__/helpers.js";
import { prisma, resetDb } from "../../test/db-helpers.js";
import { draftRevisionOf, publishableStore } from "../../test/publish-helpers.js";
import { publishStore } from "../publishing/service.js";
import { updateProduct } from "../products/service.js";

/** Torob's product API over HTTP on real PostgreSQL, with a test key pair standing in for Torob's (only Torob can sign real tokens). */
const { privateKey, publicKey } = generateKeyPairSync("ed25519");
const config = { ...testConfig, databaseUrl: process.env.DATABASE_URL!, torobPublicKeyPem: publicKey.export({ type: "spki", format: "pem" }).toString() };
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
const token = (aud: string) => {
  const now = Math.floor(Date.now() / 1000);
  const head = `${b64({ alg: "EdDSA", typ: "JWT", v: 1 })}.${b64({ aud, exp: now + 300, nbf: now - 10 })}`;
  return `${head}.${sign(null, Buffer.from(head), privateKey).toString("base64url")}`;
};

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

/** The merchant pressed «اتصال به ترب» (the channels module's own tests cover the button's route). */
const connectTorob = (storeId: string) => prisma.storeChannel.create({ data: { storeId, channel: "torob" } });

const ask = (label: string, body: unknown, tok?: string, headers: Record<string, string> = {}) =>
  fetch(`${base}/api/public/stores/${label}/torob/products`, { method: "POST", headers: { "content-type": "application/json", ...(tok ? { "x-torob-token": tok, "x-torob-token-version": "1" } : {}), ...headers }, body: JSON.stringify(body) });

describe("Torob product API (per store)", () => {
  it("answers Torob (no Origin, no cookie) with the PUBLISHED products of the store whose host the token was made for", async () => {
    const t = await publishableStore({ products: 2 });
    await updateProduct(t.owner.id, t.storeId, t.productIds[0]!, { price: 80_000, compareAtPrice: 100_000 });
    await publishStore(t.owner.id, t.storeId, { expectedDraftRevision: await draftRevisionOf(t.storeId) });
    const host = `${t.label}.localhost:3000`;

    // nothing is given to Torob before the merchant connects it: a valid token gets an empty list
    expect(await (await ask(t.label, { page: 1, sort: "date_added_desc" }, token(host))).json()).toMatchObject({ total: 0, products: [] });
    await connectTorob(t.storeId);

    const r = await ask(t.label, { page: 1, sort: "date_added_desc" }, token(host));
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("no-store");
    const json = (await r.json()) as { api_version: string; total: number; max_pages: number; products: { page_unique: string; page_url: string; current_price: number; old_price: number | null; availability: boolean; date_added: string }[] };
    expect(json).toMatchObject({ api_version: "torob_api_v3", current_page: 1, total: 2, max_pages: 1, next_cursor: null });
    const discounted = json.products.find((p) => p.page_unique === t.productIds[0]);
    expect(discounted).toMatchObject({ current_price: 80_000, old_price: 100_000, availability: true });
    expect(discounted!.page_url).toMatch(new RegExp(`^http://${t.label}\\.localhost:3000/products/`));
    expect(discounted!.date_added).toMatch(/\+00:00$/);

    // a draft change is not visible until it is published (Torob shows what shoppers see)
    await updateProduct(t.owner.id, t.storeId, t.productIds[0]!, { price: 70_000 });
    const again = (await (await ask(t.label, { page_uniques: [t.productIds[0]] }, token(host))).json()) as { products: { current_price: number }[] };
    expect(again.products[0]!.current_price).toBe(80_000);
  });

  it("refuses a missing, foreign-host or forged token (401), an incomplete body (400 in Torob's format); a store that is not live is empty", async () => {
    const t = await publishableStore({ products: 1 });
    await publishStore(t.owner.id, t.storeId, { expectedDraftRevision: await draftRevisionOf(t.storeId) });
    const other = await publishableStore({ products: 1 });
    await connectTorob(t.storeId);
    await connectTorob(other.storeId);
    const host = `${t.label}.localhost:3000`;
    expect((await ask(t.label, { page: 1, sort: "date_added_desc" })).status).toBe(401);
    expect((await ask(t.label, { page: 1, sort: "date_added_desc" }, token(`${other.label}.localhost:3000`))).status).toBe(401); // made for another shop
    expect((await ask(t.label, { page: 1, sort: "date_added_desc" }, token(host).slice(0, -4) + "AAAA")).status).toBe(401);
    const bad = await ask(t.label, { page: 1 }, token(host));
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({ error: "sort parameter is not provided" });
    // the other store is not published: valid token, empty list
    expect(await (await ask(other.label, { page: 1, sort: "date_added_desc" }, token(`${other.label}.localhost:3000`))).json()).toMatchObject({ total: 0, products: [] });
    // a browser request carrying cookies still needs the CSRF Origin check
    expect((await ask(t.label, { page: 1, sort: "date_added_desc" }, token(host), { cookie: "x=1" })).status).toBe(403);
  });
});
