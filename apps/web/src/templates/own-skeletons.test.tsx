import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { loadPublicDemo } from "@/app/themes/demo";
import { formatNumberFa } from "@store-builder/shared/lib/money";
import type { StorefrontData } from "@store-builder/shared/templates/storefront-data";
import StorefrontRenderer from "./engine/StorefrontRenderer";
import { buildView } from "./engine/view";

const PAGES = [[], ["products"], ["products", "product-1"], ["about"], ["contact"]];

function renderTheme(key: string, segments: string[] = [], change: Partial<StorefrontData> = {}, searchParams: Record<string, string> = {}) {
  const demo = loadPublicDemo(key)!;
  const view = buildView({ ...demo.data, ...change }, { basePath: "/sample", segments, mediaUrl: demo.mediaUrl, searchParams });
  if (view.status !== "ok") throw new Error(view.status);
  return renderToStaticMarkup(<StorefrontRenderer template={view.template} ctx={view.ctx} />);
}
const structures = (html: string) => [...html.matchAll(/data-structure="([^"]+)"/g)].map((m) => m[1]);

/** What every theme with a skeleton of its own must keep. */
describe.each(["bazaar", "circuit", "sormeh"])("%s has left the shared v4 layer", (key) => {
  const demo = loadPublicDemo(key)!;

  it("does not carry the shared landing layer", () => {
    expect(demo.data.template).toEqual({ key, version: 5 });
    const pages = PAGES.map((segments) => renderTheme(key, segments)).join("");
    for (const marker of ["data-catalog-tools", "مقایسه محصولات", "data-related="]) expect(pages).not.toContain(marker);
  });

  it("puts the heading before the filters, and the product name before its price", () => {
    const list = renderTheme(key, ["products"]);
    expect(list.indexOf("<h1")).toBeLessThan(list.indexOf("data-list-filters"));
    const main = renderTheme(key, ["products", "product-1"]).split("<main")[1]!;
    expect(main.indexOf("<h1")).toBeLessThan(main.indexOf(formatNumberFa(demo.data.products[0]!.price)));
  });

  it("stays whole for a store without categories, products or contact details", () => {
    const empty = { categories: [], products: [], images: {}, store: { ...demo.data.store, contact: { phone: "", email: "", address: "" }, social: { instagram: "", telegram: "", whatsapp: "" } } } as Partial<StorefrontData>;
    for (const segments of [[], ["products"], ["about"], ["contact"]]) expect(renderTheme(key, segments, empty).match(/<h1\b/g)).toHaveLength(1);
    expect(renderTheme(key, ["products"], empty)).toContain("هنوز کالایی در این فروشگاه نیست");
    expect(renderTheme(key, ["products"], {}, { q: "ناموجودترین" })).toContain("کالایی با این انتخاب‌ها پیدا نشد");
  });
});

describe("bazaar v5, the market stall", () => {
  const render = (segments: string[] = []) => renderTheme("bazaar", segments);

  it("opens with departments and a slim band, then two different shelves and the board of departments", () => {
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
  });

  it("shows the product in three columns", () => {
    expect(render(["products", "product-2"])).toContain('data-structure="three-column-product"');
  });
});

describe("circuit v5, the data sheet", () => {
  const render = (segments: string[] = [], change: Partial<StorefrontData> = {}) => renderTheme("circuit", segments, change);
  const products = loadPublicDemo("circuit")!.data.products;

  it("opens with the numbers of a real product, then index, spec rows, comparison and price list", () => {
    const html = render();
    expect(structures(html)).toEqual([
      "sticky-dark-bar", "readout-hero", "department-index", "spec-rows", "comparison-table", "notched-panel", "price-list", "checklist",
      "service-strip", "single-row-footer",
    ]);
    const hero = html.split('data-structure="readout-hero"')[1]!.split("</section>")[0]!;
    expect(hero).toContain(products[0]!.name);
    expect(hero).toContain("<b>۵۱۲</b> <small>گیگابایت</small>");
  });

  it("compares products of one department only, and marks the rows that differ", () => {
    const table = render().split('data-structure="comparison-table"')[1]!.split("</table>")[0]!;
    expect(table.match(/scope="col"/g)).toHaveLength(3); // the labels and the two laptops
    expect(table).toContain('<tr data-differs="false"><th scope="row">رم</th>');
    expect(table).toContain('<tr data-differs="true"><th scope="row">حافظه</th>');
    // without two products that share labels there is nothing to compare
    expect(render([], { products: products.map((p) => ({ ...p, specs: [] })) })).not.toContain("comparison-table");
  });

  it("switches specs and description without script, opening on what the readout does not show yet", () => {
    const tabs = (html: string) => html.split('data-structure="spec-tabs"')[1]!.split("</section>")[0]!;
    const open = (html: string) => /id="[^"]*-(specs|text)"/.exec(tabs(html).match(/<input[^>]*checked=""[^>]*>/)![0])![1];
    expect(open(render(["products", "product-1"]))).toBe("text");
    const five = products.map((p) => ({ ...p, specs: [...p.specs, { label: "رنگ", value: "نقره‌ای" }] }));
    expect(open(render(["products", "product-1"], { products: five }))).toBe("specs");
    expect(render(["products", "product-1"], { products: products.map((p) => ({ ...p, description: "" })) })).not.toContain("spec-tabs");
  });

  it("repeats the home page's service points in the footer of the other pages", () => {
    expect(render(["about"]).split("<footer")[1]).toContain("پرداخت امن");
    expect(render().split("<footer")[1]).not.toContain("پرداخت امن");
  });
});

describe("sormeh v5, the stroke of kohl", () => {
  const render = (segments: string[] = [], change: Partial<StorefrontData> = {}) => renderTheme("sormeh", segments, change);
  const { products, store } = loadPublicDemo("sormeh")!.data;
  const part = (html: string, name: string, end = "</section>") => html.split(`data-structure="${name}"`)[1]!.split(end)[0]!;

  it("opens with a centred masthead and the half arch, then words, three products and one close up", () => {
    expect(structures(render())).toEqual([
      "centred-masthead", "half-arch-hero", "category-words", "borderless-trio", "hanging-arch", "close-up", "quiet-shelf", "advice-columns",
      "service-line", "light-centred-footer",
    ]);
  });

  it("puts the logo between the two sides of the first row, above the navigation", () => {
    const header = render().split("<header")[1]!.split("</header>")[0]!;
    const at = (text: string) => header.indexOf(text);
    expect(at("باز کردن جستجو")).toBeLessThan(at("استودیو سُرمه"));
    expect(at("استودیو سُرمه")).toBeLessThan(at('aria-label="منوی اصلی"'));
  });

  it("holds a product up close that the trio above does not already show", () => {
    const html = render();
    const name = /<h3>([^<]+)<\/h3>/.exec(part(html, "close-up"))![1]!;
    expect(products.map((p) => p.name)).toContain(name);
    expect(part(html, "borderless-trio", "</ul>")).not.toContain(name);
    // with nothing in stock there is nothing to hold up
    expect(render([], { products: products.map((p) => ({ ...p, stockQuantity: 0 })) })).not.toContain("close-up");
  });

  it("shows the product in one column: name, photo, price, words, specs", () => {
    const html = part(render(["products", "product-1"]), "single-column-product", "</article>");
    const order = [`>${products[0]!.name}</h1>`, "<img", formatNumberFa(products[0]!.price), products[0]!.description!, "<dl"].map((text) => html.indexOf(text));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("offers news only where the shop really has a channel, and never a sign-up form", () => {
    const footer = (social: Partial<typeof store.social>, email = "") =>
      render([], { store: { ...store, contact: { ...store.contact, email }, social: { instagram: "", telegram: "", whatsapp: "", ...social } } }).split("<footer")[1]!;
    expect(footer({})).not.toContain("از تازه‌ها باخبر شوید");
    const withChannels = footer({ instagram: "sormeh.studio" }, "shop@example.com");
    expect(withChannels).toContain('href="https://www.instagram.com/sormeh.studio"');
    expect(withChannels).toContain('href="mailto:shop@example.com?subject=');
    expect(withChannels).not.toContain("<form");
  });
});
