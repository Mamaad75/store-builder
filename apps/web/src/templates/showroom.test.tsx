import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { loadPublicDemo, loadThemeDemo } from "@/app/themes/demo";
import { LANDING_KEYS } from "@store-builder/shared/templates/landing-content";
import StorefrontRenderer from "./engine/StorefrontRenderer";
import { buildView } from "./engine/view";

/** Themes that left the shared v4 layer in version 5 (own-skeletons.test.tsx); their published version 4 must keep every behaviour below. */
const versionOf = (key: string) => key === "sofreh" ? 5 : (["bazaar", "circuit", "sormeh", "dookht", "arcade", "golkhaneh"].includes(key) ? 4 : undefined);

function render(key: string, segments: string[]) {
  const demo = loadPublicDemo(key, versionOf(key))!;
  const view = buildView(demo.data, { basePath: "/sample", segments, mediaUrl: demo.mediaUrl });
  if (view.status !== "ok") throw new Error(view.status);
  const html = renderToStaticMarkup(<StorefrontRenderer template={view.template} ctx={view.ctx} />);
  expect(html.match(/<h1\b/g)).toHaveLength(1);
  return html;
}

describe.each(LANDING_KEYS)("%s storefront", key => {
  it("uses the starter cover and links to available alternatives", () => {
    const demo = loadThemeDemo(key, versionOf(key))!;
    const cover = demo.data.images["hero-art"]!;
    expect(demo.mediaUrl(cover.key)).toBe("/theme-demos/" + key + "-hero.webp");
    const home = render(key, []);
    expect(home).toContain('src="/theme-demos/' + key + '-hero.webp"');
    for (const slot of ["campaign", "story", "action"]) {
      expect(home).toContain('src="/theme-demos/' + key + '-' + slot + '.webp"');
    }
    expect(home).toContain('data-related="false"');
    expect(render(key, ["products"])).toContain("available=1");
    const suggestions = render(key, ["products", "product-1"]).split('data-related="true"')[1]?.split("</section>")[0];
    expect(suggestions).toContain("/sample/products/");
    expect(suggestions).not.toContain('/sample/products/product-1"');
  });

  it("uses the demo help route without adding support data to a merchant seed", () => {
    expect(render(key, ["about"])).toContain('href="/sample/contact"');
    expect(render(key, ["contact"])).toContain('href="/sample/info/faq"');
    const faq = render(key, ["info","faq"]);
    expect(faq).toContain('data-info="faq"');
    expect(faq).toContain("محصول دلخواهم");
    expect(loadThemeDemo(key, versionOf(key))!.data.store.infoPages?.faq).toBeUndefined();
  });

  it("offers image browsing and comparison inside the storefront path", () => {
    expect(render(key, ["products"])).toContain("تصاویر بزرگ");
    const page = render(key, ["products","product-1"]);
    expect(page).toContain('aria-label="مقایسه محصولات"');
    expect(page).toContain('href="/sample/products/product-2"');
  });
});

it("uses the food shop and its real pack sizes for Sofreh", () => {
  const catalog = render("sofreh", ["products"]);
  expect(catalog).toContain('data-food-grid');
  expect(catalog).toContain("۲۵۰ گرم");
  expect(catalog).not.toContain('data-structure="menu-list"');
  expect(render("sofreh", [])).not.toContain('data-structure="menu-board"');
});
