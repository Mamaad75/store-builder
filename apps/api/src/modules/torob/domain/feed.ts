import { discountOf } from "@store-builder/shared/lib/money";
import type { StorefrontData } from "@store-builder/shared/templates/storefront-data";

/**
 * Torob Product API v3 (Torob-Sync product_api_v3.md), pure: the store's PUBLISHED products (what shoppers see, live prices included) as
 * Torob items, and the four request shapes Torob sends. A product with variants is one item per variant, grouped by `product_group_id`
 * (the product id), each with its own `page_unique` and `page_url` (`?variant=`), so asking for one variant returns exactly that one.
 */
export const TOROB_PAGE_SIZE = 100;

export interface TorobProduct {
  page_unique: string;
  page_url: string;
  product_group_id: string | null;
  title: string;
  subtitle: string | null;
  current_price: number;
  old_price: number | null;
  availability: boolean;
  category_name: string | null;
  image_links: string[];
  short_desc: string | null;
  spec: Record<string, string>;
  guarantee: string | null;
  date_added: string;
  date_updated: string;
}

export interface TorobResult {
  api_version: "torob_api_v3";
  current_page?: number | null;
  total: number | null;
  max_pages: number | null;
  next_cursor: string | null;
  products: TorobProduct[];
}

export type TorobRequest =
  | { kind: "urls"; urls: string[] }
  | { kind: "uniques"; uniques: string[] }
  | { kind: "page"; page: number; sort: "date_added_desc" | "date_updated_desc" }
  | { kind: "cursor"; cursor: string | null };

/** The request body as one of Torob's four shapes, or the error message for a 400 (no defaults: an incomplete body is an error). */
export function parseTorobRequest(body: unknown): TorobRequest | { error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { error: "request body must be a JSON object" };
  const b = body as Record<string, unknown>;
  const list = (v: unknown, name: string) => {
    if (!Array.isArray(v) || v.length === 0 || v.length > 1000 || !v.every((x) => typeof x === "string" && x.length > 0 && x.length <= 2000)) return { error: `${name} must be a non-empty list of strings` };
    return v as string[];
  };
  if ("page_urls" in b) {
    const l = list(b.page_urls, "page_urls");
    return Array.isArray(l) ? { kind: "urls", urls: l } : l;
  }
  if ("page_uniques" in b) {
    const l = list(b.page_uniques, "page_uniques");
    return Array.isArray(l) ? { kind: "uniques", uniques: l } : l;
  }
  if (!("sort" in b)) return { error: "sort parameter is not provided" };
  if (b.sort === "product_id_desc") {
    if ("page" in b || "limit" in b || "size" in b) return { error: "page, limit and size are not accepted with cursor pagination" };
    if ("cursor" in b && (typeof b.cursor !== "string" || b.cursor.length === 0 || b.cursor.length > 300)) return { error: "cursor must be the next_cursor of the previous response" };
    return { kind: "cursor", cursor: typeof b.cursor === "string" ? b.cursor : null };
  }
  if (b.sort !== "date_added_desc" && b.sort !== "date_updated_desc") return { error: "sort must be one of date_added_desc, date_updated_desc, product_id_desc" };
  if (!("page" in b)) return { error: "page parameter is not provided" };
  if (typeof b.page !== "number" || !Number.isInteger(b.page) || b.page < 1 || b.page > 100_000) return { error: "page must be an integer starting from 1" };
  return { kind: "page", page: b.page, sort: b.sort };
}

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) : s);
const iso = (d: Date) => d.toISOString().replace("Z", "+00:00");

/**
 * Every item of the store. `origin`: the store's canonical origin (its verified custom domain, else its subdomain). `mediaUrl`: the public
 * URL of a stored image key (null when unknown). `times`: when each product was created and last changed.
 */
export function torobItems(data: StorefrontData, o: { origin: string; mediaUrl: (key: string) => string | null; times: Map<string, { createdAt: Date; updatedAt: Date }> }): TorobProduct[] {
  const categories = new Map(data.categories.map((c) => [c.id, c.name]));
  const out: TorobProduct[] = [];
  for (const p of data.products) {
    const t = o.times.get(p.id);
    if (!t) continue; // deleted since the snapshot was published: Torob must stop showing it
    const url = `${o.origin}/products/${encodeURIComponent(p.slug)}`;
    const images = [p.image, ...(p.gallery ?? [])].flatMap((m) => (m ? [o.mediaUrl(m.key)] : [])).filter((u): u is string => !!u);
    const spec: Record<string, string> = {};
    for (const row of p.specs) if (row.label && row.value && Object.keys(spec).length < 50) spec[clip(row.label, 100)] = clip(row.value, 300);
    const base = {
      title: clip(p.name, 500),
      subtitle: null,
      category_name: p.categoryId ? clip(categories.get(p.categoryId) ?? "", 200) || null : null,
      image_links: images.map((u) => clip(u, 1000)),
      short_desc: p.description ? clip(p.description.replace(/\s+/g, " ").trim(), 500) : null,
      guarantee: null,
      date_added: iso(t.createdAt),
      date_updated: iso(t.updatedAt),
    };
    if (p.variants.length === 0) {
      out.push({ ...base, page_unique: p.id, page_url: url, product_group_id: null, current_price: p.price, old_price: discountOf(p.price, p.compareAtPrice)?.compareAt ?? null, availability: p.stockQuantity > 0, spec });
      continue;
    }
    for (const v of p.variants) {
      const vspec = { ...spec };
      for (const opt of v.options) vspec[clip(opt.name, 100)] = clip(opt.value, 300);
      out.push({
        ...base,
        title: clip(`${p.name} - ${v.options.map((x) => x.value).join(" / ")}`, 500),
        page_unique: `${p.id}_${v.id}`,
        page_url: `${url}?variant=${encodeURIComponent(v.id)}`,
        product_group_id: p.id,
        current_price: v.price,
        old_price: discountOf(v.price, v.compareAtPrice)?.compareAt ?? null,
        availability: v.stockQuantity > 0,
        spec: vspec,
      });
    }
  }
  return out;
}

/** The answer to one request over the store's items. */
export function answerTorob(items: TorobProduct[], req: TorobRequest): TorobResult {
  const base = { api_version: "torob_api_v3" as const, next_cursor: null };
  if (req.kind === "urls" || req.kind === "uniques") {
    const want = new Set(req.kind === "urls" ? req.urls.map(normalizeUrl) : req.uniques);
    const found = items.filter((i) => want.has(req.kind === "urls" ? normalizeUrl(i.page_url) : i.page_unique));
    return { ...base, current_page: 1, total: found.length, max_pages: 1, products: found };
  }
  if (req.kind === "page") {
    const key = req.sort === "date_added_desc" ? "date_added" : "date_updated";
    const sorted = [...items].sort((a, b) => b[key].localeCompare(a[key]) || b.page_unique.localeCompare(a.page_unique));
    const start = (req.page - 1) * TOROB_PAGE_SIZE;
    return { ...base, current_page: req.page, total: items.length, max_pages: Math.max(1, Math.ceil(items.length / TOROB_PAGE_SIZE)), products: sorted.slice(start, start + TOROB_PAGE_SIZE) };
  }
  // cursor: by page_unique, highest first; the cursor is the last page_unique sent (stable when products are added or removed meanwhile)
  const sorted = [...items].sort((a, b) => b.page_unique.localeCompare(a.page_unique));
  const rest = req.cursor === null ? sorted : sorted.filter((i) => i.page_unique.localeCompare(req.cursor!) < 0);
  const page = rest.slice(0, TOROB_PAGE_SIZE);
  return { api_version: "torob_api_v3", total: null, max_pages: null, next_cursor: rest.length > TOROB_PAGE_SIZE ? page[page.length - 1]!.page_unique : null, products: page };
}

/** URLs compared without a trailing slash and with the path decoded, so Torob's spelling of a product URL still matches. */
function normalizeUrl(u: string): string {
  try {
    const url = new URL(u);
    const path = decodeURIComponent(url.pathname).replace(/\/+$/, "");
    return `${url.host.toLowerCase()}${path}${url.search}`;
  } catch {
    return u;
  }
}
