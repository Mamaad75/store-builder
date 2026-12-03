import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { makeStorefront, PRODUCT_A, PRODUCT_B } from "@store-builder/shared/testing/storefront-fixtures";
import { discountOf } from "@store-builder/shared/lib/money";
import { productDiscount, storefrontDataSchema, type StorefrontData } from "@store-builder/shared/templates/storefront-data";
import StorefrontRenderer from "./engine/StorefrontRenderer";
import { buildView } from "./engine/view";
import { listRegisteredTemplates } from "./registry";

/** The price before discount (compare-at price): struck through with the percent off, in every registered template and version. */
const TEMPLATES = listRegisteredTemplates();

function render(t: { key: string; version: number }, data: StorefrontData, segments: string[] = []) {
  const d = { ...data, template: { key: t.key, version: t.version } };
  const v = buildView(d, { basePath: "/preview/s1", segments, mediaUrl: () => null });
  if (v.status !== "ok") throw new Error(`view ${v.status} for ${t.key}@${t.version}`);
  return renderToStaticMarkup(<StorefrontRenderer template={v.template} ctx={v.ctx} />);
}

describe("discountOf / productDiscount", () => {
  it("only a compare-at price above the price is a discount; percent is whole and at least 1", () => {
    expect(discountOf(80_000, 100_000)).toEqual({ compareAt: 100_000, percent: 20 });
    expect(discountOf(999_999, 1_000_000)).toEqual({ compareAt: 1_000_000, percent: 1 });
    for (const c of [null, undefined, 80_000, 70_000]) expect(discountOf(80_000, c)).toBeNull();
  });
  it("with variants, it is that of the lowest-priced variant (the price shown)", () => {
    const variants = [
      { id: "cv1", options: [{ name: "وزن", value: "۲۵۰ گرم" }], price: 300_000, compareAtPrice: 350_000, stockQuantity: 1 },
      { id: "cv2", options: [{ name: "وزن", value: "۵۰۰ گرم" }], price: 550_000, stockQuantity: 1 },
    ];
    expect(productDiscount({ price: 300_000, compareAtPrice: undefined, variants })).toEqual({ compareAt: 350_000, percent: 14 });
    expect(productDiscount({ price: 300_000, compareAtPrice: undefined, variants: [variants[1]!] })).toBeNull();
  });
  it("the storefront data accepts it as optional (absent = none), never below 1", () => {
    const ok = makeStorefront({ products: [{ ...PRODUCT_A, compareAtPrice: PRODUCT_A.price + 1000 }] });
    expect(storefrontDataSchema.safeParse(ok).success).toBe(true);
    expect(storefrontDataSchema.safeParse(makeStorefront({ products: [{ ...PRODUCT_A, compareAtPrice: 0 }] })).success).toBe(false);
  });
});

describe.each(TEMPLATES.map((t) => [`${t.key}@${t.version}`, t] as const))("price before discount in %s", (_name, t) => {
  const discounted = { ...PRODUCT_A, compareAtPrice: PRODUCT_A.price * 2 };
  const data = makeStorefront({ products: [discounted, PRODUCT_B] });

  it("the product page shows the old price struck through and the percent off; a product without one shows nothing", () => {
    const html = render(t, data, ["products", discounted.slug]);
    expect(html).toContain('data-testid="price-discount"');
    expect(html).toContain(`<del`);
    expect(html).toContain((discounted.price * 2).toLocaleString("fa-IR"));
    expect(html).toContain("۵۰٪ تخفیف");
    // (the product page also lists other products, so "nothing" is checked in a store where no product has a discount)
    expect(render(t, makeStorefront({ products: [PRODUCT_A, PRODUCT_B] }), ["products", PRODUCT_B.slug])).not.toContain('data-testid="price-discount"');
  });

  it("a store without discounts renders exactly as before (no element at all)", () => {
    const html = render(t, makeStorefront({ products: [PRODUCT_A, PRODUCT_B] }), ["products"]);
    expect(html).not.toContain("price-discount");
    expect(html).not.toContain("<del");
  });
});
