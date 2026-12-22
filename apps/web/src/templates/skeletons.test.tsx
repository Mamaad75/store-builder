import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { loadThemeDemo } from "@/app/themes/demo";
import StorefrontRenderer from "./engine/StorefrontRenderer";
import { buildView } from "./engine/view";

/**
 * The owner's rule: a theme is a layout of its own, not the same page in other colours. Every current theme is rendered with the SAME
 * shop, and the bare element tree (no text, classes or attributes) is compared, so a change of colour, font or wording cannot pass.
 */
const KEYS = ["bazaar", "circuit", "sormeh", "dookht", "arcade", "sofreh", "golkhaneh", "khaneh"];
const shop = loadThemeDemo("bazaar")!;

function skeleton(key: string, segments: string[]) {
  const own = loadThemeDemo(key)!;
  const data = { ...own.data, products: shop.data.products, categories: shop.data.categories, images: shop.data.images, store: { ...own.data.store, contact: shop.data.store.contact, social: shop.data.store.social } };
  const view = buildView(data, { basePath: "/s", segments, mediaUrl: shop.mediaUrl });
  if (view.status !== "ok") throw new Error(view.status);
  const html = renderToStaticMarkup(<StorefrontRenderer template={view.template} ctx={view.ctx} />);
  return (html.replace(/<svg[\s\S]*?<\/svg>/g, "<svg>").match(/<\/?[a-z][a-z0-9]*/g) ?? []).join("");
}
const part = (tree: string, tag: string) => tree.slice(tree.indexOf(`<${tag}`), tree.lastIndexOf(`</${tag}`));

describe("every current theme has its own skeleton", () => {
  it.each([["home", []], ["listing", ["products"]], ["product", ["products", "product-2"]]] as [string, string[]][])("%s", (_, segments) => {
    const trees = KEYS.map((key) => skeleton(key, segments));
    expect(new Set(trees).size).toBe(KEYS.length);
    expect(new Set(trees.map((tree) => part(tree, "main"))).size).toBe(KEYS.length);
  });

  it("header and footer differ too", () => {
    const trees = KEYS.map((key) => skeleton(key, []));
    expect(new Set(trees.map((tree) => part(tree, "header"))).size).toBe(KEYS.length);
    expect(new Set(trees.map((tree) => part(tree, "footer"))).size).toBe(KEYS.length);
  });
});
