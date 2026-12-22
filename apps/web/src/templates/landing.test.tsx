import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LANDING_KEYS } from "@store-builder/shared/templates/landing-content";
import { MAX_SECTIONS_PER_PAGE } from "@store-builder/shared/templates/editor";
import { getSectionDefinition } from "@store-builder/shared/templates/section-registry";
import { mediaPublicUrl } from "@/lib/media-url";
import { loadThemeDemo } from "@/app/themes/demo";
import StorefrontRenderer from "./engine/StorefrontRenderer";
import { buildView } from "./engine/view";
import { resolveTemplate } from "./registry";

describe.each(LANDING_KEYS)("%s landing edition", (key) => {
  it("renders the merchant-editable blocks from the actual seed and demo assets", () => {
    const demo = loadThemeDemo(key, 4)!; // the landing edition is version 4 (sofreh also has a v5 redesign)
    const view = buildView(demo.data, { basePath: "/theme", segments: [], mediaUrl: demo.mediaUrl });
    if (view.status !== "ok") throw new Error(view.status);
    const html = renderToStaticMarkup(<StorefrontRenderer template={view.template} ctx={view.ctx} />);
    expect(demo.data.template.version).toBe(4);
    expect(demo.data.products).toHaveLength(6);
    expect(new Set(demo.data.products.map((p) => demo.mediaUrl(p.image!.key))).size).toBe(6);
    const previews = Array.from(html.matchAll(/<div popover="auto"[^>]* id="([^"]+)"/g), (match) => match[1]);
    expect(previews.length).toBeGreaterThan(0);
    expect(new Set(previews).size).toBe(previews.length);
    for (const id of previews) expect(html.toLowerCase()).toContain(`popovertarget="${id}"`.toLowerCase());
    const home = demo.data.pages.find((page) => page.type === "HOME")!;
    expect(home.sections.length).toBeGreaterThanOrEqual(11);
    expect(home.sections.length).toBeLessThanOrEqual(MAX_SECTIONS_PER_PAGE);
    for (const block of ["discovery", "campaign", "spotlight", "shelf", "guide"]) {
      const type = `${key}.${block}`;
      expect(html).toContain(`data-landing-section="${block}"`);
      const definition = getSectionDefinition(type)!;
      expect(definition.fields.map((field) => field.name)).toContain("title");
      expect(definition.schema.safeParse({ ...definition.defaults, injected: true }).success).toBe(false);
      expect(view.template.editor.pages.HOME.allowed).toContain(type);
      expect(resolveTemplate(key, 3)?.editor.pages.HOME.allowed).not.toContain(type);
    }
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
  });

  it("renders the campaign and story photos even with an empty catalog", () => {
    const demo = loadThemeDemo(key, 4)!;
    const view = buildView({ ...demo.data, products: [] }, { basePath: "/theme", segments: [], mediaUrl: demo.mediaUrl });
    if (view.status !== "ok") throw new Error(view.status);
    const html = renderToStaticMarkup(<StorefrontRenderer template={view.template} ctx={view.ctx} />);
    const campaignStart = html.indexOf('data-landing-section="campaign"');
    expect(campaignStart).toBeGreaterThan(-1);
    const campaign = html.slice(campaignStart, html.indexOf("</section>", campaignStart));
    expect(campaign).toContain('src="/theme-demos/' + key + '-campaign.webp"');
    expect(html).toContain('src="/theme-demos/' + key + '-story.webp"');
  });
});

it("filters the in-stock shelf and preserves the editor order", () => {
  const demo = loadThemeDemo("bazaar", 4)!;
  const view = buildView(demo.data, { basePath: "/theme", segments: [], mediaUrl: demo.mediaUrl });
  if (view.status !== "ok") throw new Error(view.status);
  const html = renderToStaticMarkup(<StorefrontRenderer template={view.template} ctx={view.ctx} />);
  const start = html.indexOf('aria-labelledby="home-available-heading"');
  const shelf = html.slice(start, html.indexOf("</section>", start));
  expect(shelf).not.toContain("product-3");
  expect(shelf).toContain("product-1");
  expect(html.indexOf('data-landing-section="campaign"')).toBeLessThan(start);
});

describe.each(LANDING_KEYS)("%s default story on existing stores", (key) => {
  it.each([1, 2, 3, 4])("renders a sample photo without saved media in version %i", (version) => {
    const demo = loadThemeDemo(key, version)!;
    const view = buildView(
      { ...demo.data, products: [], images: {} },
      { basePath: "", segments: [], mediaUrl: (mediaKey) => mediaPublicUrl(mediaKey, { S3_PUBLIC_BASE_URL: 'https://media.example.test' }) },
    );
    if (view.status !== "ok") throw new Error(view.status);
    const html = renderToStaticMarkup(<StorefrontRenderer template={view.template} ctx={view.ctx} />);
    expect(html).toContain('src="/theme-demos/' + key + '-product-3.webp"');
  });
});

it("links available products from the campaign using the storefront base path", () => {
  const demo = loadThemeDemo("bazaar", 4)!;
  const view = buildView(demo.data, { basePath: "/theme", segments: [], mediaUrl: demo.mediaUrl });
  if (view.status !== "ok") throw new Error(view.status);
  const html = renderToStaticMarkup(<StorefrontRenderer template={view.template} ctx={view.ctx} />);
  const start = html.indexOf('data-landing-section="campaign"');
  const campaign = html.slice(start, html.indexOf("</section>", start));
  expect(campaign).toContain('href="/theme/products/product-1"');
  expect(campaign).not.toContain('href="/theme/products/product-3"');
  expect(campaign.match(/href="\/theme\/products\//g)).toHaveLength(3);
});
