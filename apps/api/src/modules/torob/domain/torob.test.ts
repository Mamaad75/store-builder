import { createPublicKey, generateKeyPairSync, sign, verify } from "node:crypto";
import { describe, expect, it } from "vitest";
import { makeStorefront, PRODUCT_A, PRODUCT_B } from "@store-builder/shared/testing/storefront-fixtures";
import { answerTorob, parseTorobRequest, TOROB_PAGE_SIZE, torobItems, type TorobProduct } from "./feed.js";
import { TOROB_PUBLIC_KEY_PEM, verifyTorobToken, type SignatureCheck } from "./token.js";

const { privateKey, publicKey } = generateKeyPairSync("ed25519");
const PEM = publicKey.export({ type: "spki", format: "pem" }).toString();
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
function token(payload: Record<string, unknown>, header: Record<string, unknown> = { alg: "EdDSA", typ: "JWT", v: 1 }, key = privateKey) {
  const head = `${b64(header)}.${b64(payload)}`;
  return `${head}.${sign(null, Buffer.from(head), key).toString("base64url")}`;
}
const NOW = 1_800_000_000;
const AUD = ["shop.onyshop.ir", "koorowshcoffee.ir"];
const checker = (pem: string): SignatureCheck => {
  const key = createPublicKey(pem);
  return (input, sig) => verify(null, Buffer.from(input), key, sig);
};
const check = (t: string | undefined, now = NOW) => verifyTorobToken(t, { audiences: AUD, nowSeconds: now, signatureValid: checker(PEM) });

describe("verifyTorobToken", () => {
  it("accepts a token signed with the key, inside its time window, made for one of the store's hosts", () => {
    expect(check(token({ aud: "koorowshcoffee.ir", exp: NOW + 60, nbf: NOW - 60 }))).toBeNull();
    expect(check(token({ aud: "shop.onyshop.ir", exp: NOW + 60 }))).toBeNull();
  });
  it("refuses: missing, malformed, another algorithm, another key, a tampered payload, expired, not yet valid, another shop's host", () => {
    expect(check(undefined)).toBe("missing");
    expect(check("abc.def")).toBe("malformed");
    expect(check(token({ aud: "shop.onyshop.ir", exp: NOW + 60 }, { alg: "HS256" }))).toBe("algorithm");
    expect(check(token({ aud: "shop.onyshop.ir", exp: NOW + 60 }, { alg: "none" }))).toBe("algorithm");
    expect(check(token({ aud: "shop.onyshop.ir", exp: NOW + 60 }, undefined, generateKeyPairSync("ed25519").privateKey))).toBe("signature");
    const [h, , s] = token({ aud: "shop.onyshop.ir", exp: NOW + 60 }).split(".");
    expect(check(`${h}.${b64({ aud: "shop.onyshop.ir", exp: NOW + 99_999 })}.${s}`)).toBe("signature");
    expect(check(token({ aud: "shop.onyshop.ir", exp: NOW - 120 }))).toBe("expired");
    expect(check(token({ aud: "shop.onyshop.ir" }))).toBe("expired"); // no exp at all
    expect(check(token({ aud: "shop.onyshop.ir", exp: NOW + 600, nbf: NOW + 300 }))).toBe("not_yet_valid");
    expect(check(token({ aud: "another-shop.ir", exp: NOW + 60 }))).toBe("audience");
  });
  it("Torob's real public key is the default: a token we sign is refused with it", () => {
    expect(verifyTorobToken(token({ aud: "shop.onyshop.ir", exp: NOW + 60 }), { audiences: AUD, nowSeconds: NOW, signatureValid: checker(TOROB_PUBLIC_KEY_PEM) })).toBe("signature");
  });
});

describe("parseTorobRequest", () => {
  it("the four shapes, and Torob's error for an incomplete body (no defaults)", () => {
    expect(parseTorobRequest({ page_urls: ["https://a.ir/products/x"] })).toEqual({ kind: "urls", urls: ["https://a.ir/products/x"] });
    expect(parseTorobRequest({ page_uniques: ["p1_v1"] })).toEqual({ kind: "uniques", uniques: ["p1_v1"] });
    expect(parseTorobRequest({ page: 2, sort: "date_updated_desc" })).toEqual({ kind: "page", page: 2, sort: "date_updated_desc" });
    expect(parseTorobRequest({ sort: "product_id_desc" })).toEqual({ kind: "cursor", cursor: null });
    expect(parseTorobRequest({ sort: "product_id_desc", cursor: "p5" })).toEqual({ kind: "cursor", cursor: "p5" });
    expect(parseTorobRequest({ page: 1 })).toEqual({ error: "sort parameter is not provided" });
    for (const bad of [null, [], {}, { sort: "date_added_desc" }, { page: 0, sort: "date_added_desc" }, { page: 1, sort: "price" }, { page_urls: [] }, { sort: "product_id_desc", page: 1 }]) {
      expect(parseTorobRequest(bad), JSON.stringify(bad)).toHaveProperty("error");
    }
  });
});

describe("torobItems / answerTorob", () => {
  const times = new Map([
    [PRODUCT_A.id, { createdAt: new Date("2026-11-01T10:00:00Z"), updatedAt: new Date("2026-12-01T10:00:00Z") }],
    [PRODUCT_B.id, { createdAt: new Date("2026-11-02T10:00:00Z"), updatedAt: new Date("2026-11-03T10:00:00Z") }],
  ]);
  const variants = [
    { id: "v1", options: [{ name: "وزن", value: "۲۵۰ گرم" }], price: 300_000, compareAtPrice: 350_000, stockQuantity: 2 },
    { id: "v2", options: [{ name: "وزن", value: "۵۰۰ گرم" }], price: 550_000, stockQuantity: 0 },
  ];
  const data = makeStorefront({ products: [{ ...PRODUCT_A, compareAtPrice: 150_000, specs: [{ label: "برند", value: "بمباس" }], image: { key: "s/a/main.webp", width: 1200, height: 1200 } }, { ...PRODUCT_B, variants }] });
  const items = torobItems(data, { origin: "https://koorowshcoffee.ir", mediaUrl: (k) => `https://media.onyshop.ir/b/${k}`, times });

  it("a product without variants is one item; one with variants is one item per variant, grouped, with its own URL and price", () => {
    expect(items).toHaveLength(3);
    expect(items[0]).toMatchObject({
      page_unique: PRODUCT_A.id,
      page_url: `https://koorowshcoffee.ir/products/${encodeURIComponent(PRODUCT_A.slug)}`,
      product_group_id: null,
      title: PRODUCT_A.name,
      current_price: 125_000,
      old_price: 150_000,
      availability: true,
      category_name: "چای",
      image_links: ["https://media.onyshop.ir/b/s/a/main.webp"],
      spec: { برند: "بمباس" },
      date_added: "2026-11-01T10:00:00.000+00:00",
      date_updated: "2026-12-01T10:00:00.000+00:00",
    });
    expect(items.slice(1).map((i) => [i.page_unique, i.product_group_id, i.current_price, i.old_price, i.availability, i.spec])).toEqual([
      [`${PRODUCT_B.id}_v1`, PRODUCT_B.id, 300_000, 350_000, true, { وزن: "۲۵۰ گرم" }],
      [`${PRODUCT_B.id}_v2`, PRODUCT_B.id, 550_000, null, false, { وزن: "۵۰۰ گرم" }],
    ]);
    expect(items[1]!.page_url).toMatch(/\?variant=v1$/);
    expect(items[1]!.title).toContain("۲۵۰ گرم");
  });

  it("a product deleted since publishing is left out", () => {
    expect(torobItems(data, { origin: "https://x.ir", mediaUrl: () => null, times: new Map([[PRODUCT_A.id, times.get(PRODUCT_A.id)!]]) })).toHaveLength(1);
  });

  it("by URL (trailing slash, encoded or not) or by page_unique: exactly the asked items; unknown ones are simply absent", () => {
    const url = items[1]!.page_url;
    expect(answerTorob(items, { kind: "urls", urls: [url] }).products.map((p) => p.page_unique)).toEqual([`${PRODUCT_B.id}_v1`]);
    expect(answerTorob(items, { kind: "urls", urls: [`https://koorowshcoffee.ir/products/${PRODUCT_A.slug}/`] }).total).toBe(1);
    expect(answerTorob(items, { kind: "uniques", uniques: ["nope"] })).toMatchObject({ total: 0, max_pages: 1, products: [] });
  });

  it("pages of exactly 100 sorted by date; cursor pages by page_unique with a stable next_cursor and null at the end", () => {
    const many: TorobProduct[] = Array.from({ length: 250 }, (_, i) => ({ ...items[0]!, page_unique: `p${String(i).padStart(3, "0")}`, date_added: `2026-01-01T00:00:${String(i % 60).padStart(2, "0")}.000+00:00` }));
    const p1 = answerTorob(many, { kind: "page", page: 1, sort: "date_added_desc" });
    expect([p1.products.length, p1.total, p1.max_pages, p1.current_page]).toEqual([TOROB_PAGE_SIZE, 250, 3, 1]);
    expect(answerTorob(many, { kind: "page", page: 3, sort: "date_added_desc" }).products).toHaveLength(50);
    expect(answerTorob(many, { kind: "page", page: 4, sort: "date_added_desc" }).products).toHaveLength(0);
    const c1 = answerTorob(many, { kind: "cursor", cursor: null });
    expect([c1.products[0]!.page_unique, c1.next_cursor, c1.total]).toEqual(["p249", "p150", null]);
    const c2 = answerTorob(many, { kind: "cursor", cursor: c1.next_cursor });
    expect(c2.products[0]!.page_unique).toBe("p149");
    const c3 = answerTorob(many, { kind: "cursor", cursor: c2.next_cursor });
    expect([c3.products.length, c3.next_cursor]).toEqual([50, null]);
  });
});
