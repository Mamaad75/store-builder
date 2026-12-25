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
describe.each(["bazaar", "circuit", "sormeh", "dookht", "arcade", "sofreh", "golkhaneh"])("%s has left the shared v4 layer", (key) => {
  const demo = loadPublicDemo(key)!;

  it("does not carry the shared landing layer", () => {
    expect(demo.data.template).toEqual({ key, version: key === "sofreh" ? 6 : 5 });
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

describe("dookht v5, the magazine", () => {
  const render = (segments: string[] = [], change: Partial<StorefrontData> = {}) => renderTheme("dookht", segments, change);
  const { products, pages } = loadPublicDemo("dookht")!.data;
  const part = (html: string, name: string, end = "</section>") => html.split(`data-structure="${name}"`)[1]!.split(end)[0]!;

  it("opens with a full-page cover, then the rail, an uneven spread, a headline over a photo and one outfit", () => {
    expect(structures(render())).toEqual([
      "header-over-photo", "full-page-cover", "photo-rail", "uneven-spread", "headline-over-photo", "outfit-credits", "editor-notes", "fact-line",
      "minimal-dark-footer",
    ]);
  });

  it("lays the header over the photo only where a cover follows it", () => {
    const withoutCover = pages.map((page) => (page.type === "HOME" ? { ...page, sections: page.sections.filter((section) => section.type !== "hero") } : page));
    for (const html of [render(["products"]), render(["products", "product-1"]), render([], { pages: withoutCover })]) {
      expect(html).toContain('data-structure="plain-header"');
      expect(html).not.toContain("header-over-photo");
    }
  });

  it("keeps the cover plain black when the shop has no photo yet", () => {
    const bare = render([], { images: {}, products: products.map((p) => ({ ...p, image: null })) });
    const cover = part(bare, "full-page-cover");
    expect(cover).toContain("<h1");
    expect(cover).not.toContain("<figure");
    expect(part(render(), "full-page-cover")).toContain("<figure");
  });

  it("builds the outfit from one available piece of each department", () => {
    const names = (change: Partial<StorefrontData> = {}) => [...part(render([], change), "outfit-credits").matchAll(/<li><a [^>]*>([^<]+)</g)].map((m) => m[1]!);
    const departments = names().map((name) => products.find((p) => p.name === name)!.categoryId);
    expect(new Set(departments).size).toBe(4);
    expect(names()).not.toContain("کیف دوشی چرمی"); // sold out
    // a shop with one department still fills the list, without repeating a product
    const one = names({ products: products.map((p) => ({ ...p, categoryId: products[0]!.categoryId })) });
    expect(new Set(one).size).toBe(4);
  });

  it("shows every photo of the product in one column, with the open size guide in the panel", () => {
    const image = (digit: string) => ({ key: `stores/demo/${digit.repeat(32)}.webp`, width: 480, height: 600 });
    const html = part(render(["products", "product-1"], { products: products.map((p) => ({ ...p, gallery: [image("2"), image("3")] })) }), "full-height-gallery", "</article>");
    expect(html.match(/<img/g)).toHaveLength(3);
    expect(html).toContain("تصویر ۳");
    expect(html).toMatch(/data-structure="size-guide" open=""/);
    expect(html.match(/<tbody>.*<\/tbody>/)![0].match(/<th scope="row">/g)).toHaveLength(4);
    // the shop can remove the guide from its products page
    const without = pages.map((page) => ({ ...page, sections: page.sections.filter((section) => section.type !== "dookht.sizeGuide") }));
    expect(render(["products", "product-1"], { pages: without })).not.toContain("size-guide");
  });
});

describe("arcade v5, the ticket", () => {
  const render = (segments: string[] = [], change: Partial<StorefrontData> = {}, searchParams: Record<string, string> = {}) => renderTheme("arcade", segments, change, searchParams);
  const { products, categories, pages, store } = loadPublicDemo("arcade")!.data;
  const part = (html: string, name: string, end = "</section>") => html.split(`data-structure="${name}"`)[1]!.split(end)[0]!;

  it("opens beside a column of platforms with a band and platform keys, then tickets, steps, one big ticket and item slots", () => {
    expect(structures(render())).toEqual([
      "platform-column", "platform-band", "platform-keys", "tickets", "level-steps", "big-ticket", "item-slots", "question-list", "status-line",
      "support-footer",
    ]);
  });

  it("marks the chosen platform in the column, and keeps the search words when another one is chosen", () => {
    const column = part(render(["products"], {}, { category: categories[1]!.slug, q: "کنسول", sort: "cheap" }), "platform-column", "</header>");
    const links = [...column.matchAll(/<a href="([^"]*)"( aria-current="page")?><span>([^<]+)<\/span>/g)].map((m) => ({ href: m[1]!, current: Boolean(m[2]), name: m[3]! }));
    expect(links.map((link) => link.name)).toEqual(["همهٔ کالاها", ...categories.map((c) => c.name)]);
    expect(links.filter((link) => link.current).map((link) => link.name)).toEqual([categories[1]!.name]);
    for (const { href } of links) expect(href).toMatch(/[?;&]q=.*sort=cheap|sort=cheap.*q=/);
    // the product page points at the platform of the product
    expect(part(render(["products", "product-4"]), "platform-column", "</header>")).toMatch(/aria-current="true"><span>کامپیوتر</);
  });

  it("offers on each platform key only a price that can be bought now", () => {
    const keys = (change: Partial<StorefrontData> = {}) => part(render([], change), "platform-keys");
    expect(keys()).toContain(`از ${formatNumberFa(380000)}`); // the cheaper mobile product is sold out
    expect(keys()).not.toContain(formatNumberFa(295000));
    expect(keys({ products: products.map((p) => ({ ...p, stockQuantity: 0 })) })).not.toContain("تومان");
  });

  it("puts name, facts, stock and price on every ticket", () => {
    const ticket = part(render(["products"]), "tickets", "</article>");
    const order = [`>${products[0]!.name}</a>`, "<dt>ریجن</dt><dd>آمریکا</dd>", "موجود", formatNumberFa(products[0]!.price)].map((text) => ticket.indexOf(text));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("repeats platform and region beside the price, and shows the delivery steps of the shop", () => {
    const html = part(render(["products", "product-1"]), "ticket-purchase", "</article>");
    const panel = html.split("<aside")[1]!.split("</aside>")[0]!;
    expect(panel).toContain("با حساب شما جور است؟");
    expect([...panel.matchAll(/<dt>([^<]+)<\/dt>/g)].map((m) => m[1])).toEqual(["پلتفرم", "ریجن"]);
    expect(html).toContain('data-structure="level-steps"');
    // a product without such facts asks nothing, and a shop without the steps section shows none
    const plain = render(["products", "product-1"], {
      products: products.map((p) => ({ ...p, specs: [{ label: "رنگ", value: "آبی" }] })),
      pages: pages.map((page) => ({ ...page, sections: page.sections.filter((section) => section.type !== "arcade.steps") })),
    });
    expect(plain).not.toContain("با حساب شما جور است؟");
    expect(plain).not.toContain("level-steps");
  });

  it("shows the ways to reach the shop once: in the footer, or in the page on the contact page", () => {
    const channels = (html: string) => html.match(/<address/g)?.length ?? 0;
    expect(channels(render())).toBe(1);
    expect(render().split("<footer")[1]).toContain("<address");
    expect(channels(render(["contact"]))).toBe(1);
    expect(render(["contact"]).split("<footer")[1]).not.toContain("<address");
    expect(channels(render([], { store: { ...store, contact: { phone: "", email: "", address: "" }, social: { instagram: "", telegram: "", whatsapp: "" } } }))).toBe(0);
  });
});

describe("sofreh v6, the cloth", () => {
  const render = (segments: string[] = [], change: Partial<StorefrontData> = {}, searchParams: Record<string, string> = {}) => renderTheme("sofreh", segments, change, searchParams);
  const { products, categories, pages, store } = loadPublicDemo("sofreh")!.data;
  const part = (html: string, name: string, end = "</section>") => html.split(`data-structure="${name}"`)[1]!.split(end)[0]!;

  it("sells beans and coffee equipment: every sample product states what a coffee buyer asks", () => {
    expect(categories.map((c) => c.name)).toEqual(["دانهٔ قهوه", "دم‌آوری", "فنجان و ماگ"]);
    for (const p of products.filter((item) => item.categoryId === categories[0]!.id)) expect(p.specs.map((row) => row.label)).toEqual(["نت‌های طعم", "درجهٔ رست", "وزن"]);
  });

  it("opens with a band and the chapters, then the dotted list, a starter set, half a plate, recipes and the hours board", () => {
    expect(structures(render())).toEqual([
      "order-line", "roast-band", "chapter-words", "dotted-list", "starter-set", "half-plate", "recipe-columns", "hours-board", "dotted-notes", "plain-question",
      "address-footer",
    ]);
  });

  it("runs every line from the name to its price, with the unit heard but written once", () => {
    const line = part(render(["products"]), "dotted-list", "</article>");
    const order = [`>${products[0]!.name}</a>`, "<del>", `<strong>${formatNumberFa(products[0]!.price)}<span`, "رست متوسط", "٪ تخفیف"].map((text) => line.indexOf(text));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(line).toMatch(/<span class="[^"]*"> تومان<\/span>/);
  });

  it("groups the list by category, and stops grouping when the shopper sorts it", () => {
    const heads = (html: string) => [...part(html, "cloth-catalog").matchAll(/<h2>([^<]+)<\/h2>/g)].map((m) => m[1]);
    expect(heads(render(["products"]))).toEqual(categories.map((c) => c.name));
    expect(heads(render(["products"], {}, { sort: "cheap" }))).toEqual([]);
  });

  it("adds up one product in stock from each category", () => {
    const first = categories.map((c) => products.find((p) => p.categoryId === c.id && p.stockQuantity > 0)!);
    expect(part(render(), "starter-set")).toContain(formatNumberFa(first.reduce((sum, p) => sum + p.price, 0)));
    expect(render([], { products: products.map((p) => ({ ...p, stockQuantity: 0 })) })).not.toContain("starter-set");
  });

  it("shows the roast scale and the shop's recipes beside a coffee, and neither beside a kettle", () => {
    const coffee = render(["products", "product-4"]);
    expect(coffee).toContain('aria-label="درجهٔ رست: تیره"');
    expect(coffee).toMatch(/data-level="5" data-on="true"/);
    expect(coffee).toContain("recipe-columns");
    const kettle = render(["products", "product-6"]);
    expect(kettle).not.toContain("درجهٔ رست");
    expect(kettle).not.toContain("recipe-columns");
    const noGuide = pages.map((page) => ({ ...page, sections: page.sections.filter((section) => section.type !== "sofreh.guide") }));
    expect(render(["products", "product-4"], { pages: noGuide })).not.toContain("recipe-columns");
  });

  it("offers phone and WhatsApp in the header only when the shop has them, and the address with a safe map link", () => {
    const header = part(render(), "order-line", "</header>");
    expect(header).toContain('href="tel:');
    expect(header).toContain('href="https://wa.me/989120000000"');
    const bare = { store: { ...store, contact: { phone: "", email: "", address: "" }, social: { instagram: "", telegram: "", whatsapp: "" } } };
    expect(part(render([], bare), "order-line", "</header>")).not.toMatch(/tel:|wa\.me/);
    expect(render([], bare)).not.toContain("google.com/maps");
    const hostile = render([], { store: { ...store, contact: { ...store.contact, address: 'تهران "&q=x#' } } });
    expect(hostile).toContain(`query=${encodeURIComponent('تهران "&q=x#')}"`);
    // the contact page shows the address itself, so the footer does not repeat it
    expect(render(["contact"]).match(/google\.com\/maps/g)).toHaveLength(1);
  });
});

describe("golkhaneh v5, the glasshouse", () => {
  const render = (segments: string[] = [], change: Partial<StorefrontData> = {}, searchParams: Record<string, string> = {}) => renderTheme("golkhaneh", segments, change, searchParams);
  const { products, categories, pages, store } = loadPublicDemo("golkhaneh")!.data;
  const part = (html: string, name: string, end = "</section>") => html.split(`data-structure="${name}"`)[1]!.split(end)[0]!;

  it("opens with the window, the wall of occasions and pairs of arches, then the clock, written cards, a table flower and care notes", () => {
    expect(structures(render())).toEqual([
      "deadline-bar", "glasshouse-window", "occasion-wall", "arch-pairs", "deadline-clock", "written-cards", "table-flower", "care-notes", "evening-bouquet",
      "garden-footer",
    ]);
  });

  it("says the whole delivery promise above the header on every page, and nothing when the shop removed it", () => {
    for (const segments of PAGES) {
      const header = part(render(segments), "deadline-bar", "</header>");
      expect(header.indexOf("<strong>ارسال همان روز</strong><span>تا ساعت ۱۸</span>")).toBeGreaterThan(0);
      expect(header.indexOf("تا ساعت ۱۸")).toBeLessThan(header.indexOf("<nav"));
    }
    const quiet = pages.map((page) => ({ ...page, sections: page.sections.filter((section) => section.type !== "golkhaneh.delivery") }));
    expect(render([], { pages: quiet })).not.toContain("ارسال همان روز");
  });

  it("points the clock at the hour the shop wrote", () => {
    const withBadge = (badge: string) => pages.map((page) => ({ ...page, sections: page.sections.map((section) => section.type === "golkhaneh.delivery" ? { ...section, props: { ...section.props, badge } } as typeof section : section) }));
    expect(part(render([], { pages: withBadge("تا ساعت ۱۶") }), "deadline-clock")).toContain('stroke-width="5" stroke-linecap="round" transform="rotate(120 50 50)"');
    expect(part(render([], { pages: withBadge("پیش از ظهر") }), "deadline-clock")).not.toContain("<circle cx=\"50\" cy=\"50\" r=\"47\"");
  });

  it("slides one flower in stock of every occasion behind the glass, each reachable by a link", () => {
    const hero = part(render(), "glasshouse-window");
    const targets = [...hero.matchAll(/<figure id="([^"]+)"/g)].map((m) => m[1]);
    expect(targets).toHaveLength(categories.length + 1); // the shop's own photo first
    expect([...hero.matchAll(/href="#([^"]+)"/g)].map((m) => m[1])).toEqual(targets);
    expect(hero).not.toContain(products.find((p) => p.stockQuantity === 0)!.name);
    expect(hero.match(/fetchPriority="high"/gi)).toHaveLength(1);
  });

  it("lists two arches to a row and names the fact it shows", () => {
    const list = part(render(["products"]), "arch-catalog");
    expect(list.match(/<article/g)).toHaveLength(products.length);
    expect(list).toContain("نور: غیرمستقیم");
    expect(render(["products"], {}, { category: categories[0]!.slug })).toContain(`<small>گل برای</small> ${categories[0]!.name}</h1>`);
  });

  it("writes a card for the chosen occasion: the flower's own occasion is chosen, and WhatsApp carries the words", () => {
    const card = part(render(["products", "product-7"]), "message-card", "</fieldset>");
    expect(card.match(/type="radio"/g)).toHaveLength(6);
    expect(card.match(/checked=""/g)).toHaveLength(1);
    expect(card).toMatch(/checked=""[^>]*\/><label[^>]*>عاشقانه<\/label>/);
    const links = [...card.matchAll(/href="https:\/\/wa\.me\/989120000000\?text=([^"]+)"/g)].map((m) => decodeURIComponent(m[1]!));
    expect(links).toHaveLength(6);
    expect(links[0]).toContain("سفارش «دسته‌گل رز قرمز»");
    expect(links[0]).toContain("متن کارت (تولد): تولدت مبارک!");
  });

  it("still offers the words without WhatsApp, and no card for a flower that is out of stock", () => {
    const bare = { store: { ...store, contact: { phone: "", email: "", address: "" }, social: { instagram: "", telegram: "", whatsapp: "" } } };
    const card = part(render(["products", "product-1"], bare), "message-card", "</fieldset>");
    expect(card).not.toContain("wa.me");
    expect(card).toContain("هنگام سفارش به فروشگاه بگویید");
    expect(render(["products", "product-5"])).not.toContain("message-card");
  });
});
