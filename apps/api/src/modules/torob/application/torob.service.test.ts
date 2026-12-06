import { describe, expect, it } from "vitest";
import { makeStorefront, PRODUCT_A } from "@store-builder/shared/testing/storefront-fixtures";
import { TorobFeedService } from "./torob.service.js";
import type { TorobSources } from "./ports.js";

/** The service's order of checks with fake sources: token, then request, then the store's data. */
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
const tok = (aud: string) => `${b64({ alg: "EdDSA" })}.${b64({ aud, exp: 2_000_000_000 })}.${Buffer.alloc(64).toString("base64url")}`;

function setup(over: Partial<TorobSources> = {}) {
  const refused: string[] = [];
  const s: TorobSources = {
    hostsOf: async (label) => ({ audiences: [`${label}.onyshop.ir`], canonicalOrigin: `https://${label}.onyshop.ir` }),
    publishedData: async () => ({ storeId: "s1", data: makeStorefront({ products: [PRODUCT_A] }) }),
    productTimes: async () => new Map([[PRODUCT_A.id, { createdAt: new Date("2026-01-01T00:00:00Z"), updatedAt: new Date("2026-01-02T00:00:00Z") }]]),
    mediaUrl: () => null,
    signatureValid: () => true, // the signature itself is the infrastructure's (tested in the domain and DB tests)
    nowSeconds: () => 1_900_000_000,
    refused: (_l, p) => void refused.push(p),
    ...over,
  };
  return { svc: new TorobFeedService(s), refused };
}

describe("TorobFeedService", () => {
  it("a valid token for the store's host gets the list, with URLs on the store's canonical origin", async () => {
    const r = await setup().svc.products("shop", tok("shop.onyshop.ir"), { page: 1, sort: "date_added_desc" });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ total: 1, products: [{ page_unique: PRODUCT_A.id, page_url: expect.stringMatching(/^https:\/\/shop\.onyshop\.ir\/products\//) }] });
  });
  it("the token is checked before anything else (401, logged without the token); a bad body is 400; a store not live is empty", async () => {
    const t = setup();
    expect(await t.svc.products("shop", tok("other.onyshop.ir"), { page: 1, sort: "date_added_desc" })).toMatchObject({ status: 401 });
    expect(await t.svc.products("shop", undefined, {})).toMatchObject({ status: 401 });
    expect(t.refused).toEqual(["audience", "missing"]);
    expect(await t.svc.products("shop", tok("shop.onyshop.ir"), {})).toMatchObject({ status: 400, body: { error: "sort parameter is not provided" } });
    const off = setup({ publishedData: async () => null });
    expect(await off.svc.products("shop", tok("shop.onyshop.ir"), { sort: "product_id_desc" })).toMatchObject({ status: 200, body: { total: null, next_cursor: null, products: [] } });
  });
});
