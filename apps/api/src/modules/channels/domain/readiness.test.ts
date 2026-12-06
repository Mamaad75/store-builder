import { describe, expect, it } from "vitest";
import { makeStorefront, PRODUCT_A, PRODUCT_B } from "@store-builder/shared/testing/storefront-fixtures";
import { torobReadiness } from "./readiness.js";

describe("torobReadiness", () => {
  it("not published: nothing is sent", () => {
    expect(torobReadiness(null)).toEqual({ published: false, items: 0, products: 0, withoutImage: [], smallImage: [] });
  });
  it("counts one item per product or variant, and names products without an image or with a small one", () => {
    const data = makeStorefront({
      products: [
        { ...PRODUCT_A, image: { key: "s/a.webp", width: 1200, height: 1200 } },
        { ...PRODUCT_B, image: { key: "s/b.webp", width: 500, height: 900 }, variants: [{ id: "v1", options: [{ name: "وزن", value: "۲۵۰ گرم" }], price: 1, stockQuantity: 1 }, { id: "v2", options: [{ name: "وزن", value: "۵۰۰ گرم" }], price: 2, stockQuantity: 1 }] },
        { ...PRODUCT_A, id: "p-c", slug: "c", name: "بدون عکس", image: null },
      ],
    });
    expect(torobReadiness(data)).toEqual({ published: true, items: 4, products: 3, withoutImage: ["بدون عکس"], smallImage: [PRODUCT_B.name] });
  });
});
