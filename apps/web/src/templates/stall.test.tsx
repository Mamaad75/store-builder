import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { loadPublicDemo } from "@/app/themes/demo";
import { formatNumberFa } from "@store-builder/shared/lib/money";
import type { StorefrontData } from "@store-builder/shared/templates/storefront-data";
import StorefrontRenderer from "./engine/StorefrontRenderer";
import { buildView } from "./engine/view";

const demo = loadPublicDemo("bazaar")!;

function render(segments: string[] = [], change: Partial<StorefrontData> = {}, searchParams: Record<string, string> = {}) {
  const view = buildView({ ...demo.data, ...change }, { basePath: "/sample", segments, mediaUrl: demo.mediaUrl, searchParams });
  if (view.status !== "ok") throw new Error(view.status);
  return renderToStaticMarkup(<StorefrontRenderer template={view.template} ctx={view.ctx} />);
}
const structures = (html: string) => [...html.matchAll(/data-structure="([^"]+)"/g)].map((m) => m[1]);

describe("bazaar v5, the market stall", () => {
  it("opens with departments and a slim band, then two different shelves and the board of departments", () => {
    expect(demo.data.template).toEqual({ key: "bazaar", version: 5 });
    expect(structures(render())).toEqual([
      "stall-awning", "category-circles", "slim-band", "card-shelf", "paired-offers", "column-list",
      "department-board", "offer-strip", "buying-steps", "service-strip", "dense-footer",
    ]);
  });

  it("shows four products to a row and hangs the percent off on the picture", () => {
    const html = render(["products"]);
    expect(html).toContain('data-columns="4"');
    expect(html.match(/data-available="(true|false)"/g)).toHaveLength(8);
    expect(html).toContain("۱۵٪");
    expect(html).toContain(`<del>${formatNumberFa(2890000)}</del>`);
    // the heading comes before the filter form
    expect(html.indexOf("<h1")).toBeLessThan(html.indexOf('data-list-filters'));
  });

  it("puts the product name before the price in the reading order", () => {
    const html = render(["products", "product-2"]);
    expect(html).toContain('data-structure="three-column-product"');
    expect(html.indexOf("<h1")).toBeGreaterThan(html.indexOf("data-gallery") === -1 ? 0 : html.indexOf("data-gallery"));
    expect(html.indexOf("<h1")).toBeLessThan(html.indexOf('aria-label="خرید این کالا"'));
  });

  it("does not carry the shared v4 landing layer", () => {
    const pages = [render(), render(["products"]), render(["products", "product-1"]), render(["about"]), render(["contact"])].join("");
    for (const marker of ["data-catalog-tools", "مقایسه محصولات", "data-related="]) expect(pages).not.toContain(marker);
  });

  it("stays whole for a store without categories, products or contact details", () => {
    const empty = { categories: [], products: [], images: {}, store: { ...demo.data.store, contact: { phone: "", email: "", address: "" }, social: { instagram: "", telegram: "", whatsapp: "" } } } as Partial<StorefrontData>;
    for (const segments of [[], ["products"], ["about"], ["contact"]]) expect(render(segments, empty).match(/<h1\b/g)).toHaveLength(1);
    expect(structures(render([], empty))).not.toContain("category-circles");
    expect(render(["products"], empty)).toContain("هنوز کالایی در این فروشگاه نیست");
    expect(render(["products"], {}, { q: "ناموجودترین" })).toContain("کالایی با این انتخاب‌ها پیدا نشد");
  });
});
