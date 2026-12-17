import { z } from "zod";
import { enamadSchema, enamadVerifySchema } from "../lib/enamad.js";
import { announcementSchema, infoPagesSchema } from "../modules/stores/info-pages.js";
import { discountOf, formatToman, MAX_PRICE_TOMAN } from "../lib/money.js";
import { MAX_SPEC_ROWS, specRowSchema } from "../lib/product-specs.js";
import { MAX_OPTIONS, MAX_VARIANTS_PER_PRODUCT } from "../modules/inventory/variants.js";
import { MEDIA_KEY_RE } from "../lib/storage/keys.js";
import { isCanonicalSlug } from "../lib/text.js";
import { pageSectionSchema, type PageSection } from "./section-parse.js";
import { DEFAULT_TYPOGRAPHY, PAGE_TYPES, typographySchema } from "./sections.js";

/**
 * The ONE data contract a storefront is rendered from.
 *
 *  - Draft preview builds it from the live (draft) tables, owner-scoped.
 *  - The published storefront (phase 10) will store exactly this shape in `StoreVersion.snapshot`
 *    and read it back through the same schema.
 *
 * Templates and sections only ever see this type: never a Prisma row, never a user id, never a
 * database id other than opaque product/category ids. It is validated strictly at the boundary
 * (`storefrontDataSchema`), so persisted JSON is never trusted by type alone.
 */
export const STOREFRONT_SCHEMA_VERSION = 1;

const slug = z.string().refine(isCanonicalSlug, "canonical slug expected");
const id = z.string().min(1).max(64);

/**
 * A published image reference: the RELATIVE object key plus its real dimensions. No host or bucket is ever stored
 * here (nor in the database): the public URL is built at render time by `RenderContext.mediaUrl`.
 * Optional with a null default so data/snapshots written before media existed stay valid under schemaVersion 1.
 */
export const mediaRefSchema = z
  .object({ key: z.string().regex(MEDIA_KEY_RE), width: z.number().int().min(1).max(2048), height: z.number().int().min(1).max(2048), variants: z.literal(true).optional() })
  .strict();
export type MediaRef = z.infer<typeof mediaRefSchema>;

export const storefrontStoreSchema = z
  .object({
    name: z.string().min(1).max(80),
    direction: z.enum(["rtl", "ltr"]),
    primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    contact: z.object({ phone: z.string().max(40), email: z.string().max(254), address: z.string().max(300) }).strict(),
    social: z.object({ instagram: z.string().max(64), telegram: z.string().max(64), whatsapp: z.string().max(64) }).strict(),
    logo: mediaRefSchema.nullable().default(null),
    typography: typographySchema.default(DEFAULT_TYPOGRAPHY),
    // Owner-written short description (phase 11). Deliberately OPTIONAL WITHOUT a default and absent when empty: snapshots
    // and drafts of stores that never set one are byte-for-byte what they were before, so no content hash changes.
    description: z.string().max(160).optional(),
    // The eNamad seal (phase: merchant trust). Absent when unset, for the same reason as `description`.
    enamad: enamadSchema.optional(),
    // eNamad's domain-ownership code (the store host renders <meta name="enamad">). Absent when unset, as `enamad`.
    enamadVerify: enamadVerifySchema.optional(),
    // The information pages (terms, shipping, returns, privacy, FAQ) and the announcement bar: absent when empty, for the same reason.
    infoPages: infoPagesSchema.optional(),
    announcement: announcementSchema.optional(),
  })
  .strict();

export const storefrontPageSchema = z
  .object({
    type: z.enum(PAGE_TYPES),
    title: z.string().min(1).max(80),
    slug: z.string().min(1).max(60),
    position: z.number().int().min(0).max(1000),
    // Any valid section of the global registry (core or theme-specific); validated by its own strict schema.
    sections: z.array(pageSectionSchema).max(30),
  })
  .strict();

/** A blog post of the published site. Absent from the data (like `gallery`) when the store has none, so existing snapshots keep their hash. */
export const storefrontPostSchema = z
  .object({
    slug,
    title: z.string().min(1).max(120),
    excerpt: z.string().max(300).optional(),
    body: z.string().min(1).max(10_000),
    publishedAt: z.string().max(40),
  })
  .strict();

export const storefrontCategorySchema = z.object({ id, name: z.string().min(1).max(60), slug }).strict();

/** Phase 3.2: a purchasable combination as the storefront shows it (no SKU: internal to the merchant). */
export const storefrontVariantSchema = z
  .object({
    id,
    options: z.array(z.object({ name: z.string().min(1).max(30), value: z.string().min(1).max(40) }).strict()).min(1).max(MAX_OPTIONS),
    price: z.number().int().min(0).max(MAX_PRICE_TOMAN),
    // The price before discount, struck through. OPTIONAL WITHOUT a default and absent when there is none (as `gallery`), so the data and
    // content hash of a store without discounts are byte-for-byte what they were before.
    compareAtPrice: z.number().int().min(1).max(MAX_PRICE_TOMAN).optional(),
    stockQuantity: z.number().int().min(0).max(1_000_000),
  })
  .strict();

export const storefrontProductSchema = z
  .object({
    id,
    name: z.string().min(1).max(120),
    slug,
    description: z.string().max(5000),
    price: z.number().int().min(0).max(MAX_PRICE_TOMAN),
    // Without variants only (with variants each variant carries its own); absent when there is none (see the variant schema).
    compareAtPrice: z.number().int().min(1).max(MAX_PRICE_TOMAN).optional(),
    stockQuantity: z.number().int().min(0).max(1_000_000),
    categoryId: id.nullable(),
    image: mediaRefSchema.nullable().default(null),
    // Product specifications (product data, independent of theme and category). Optional with an empty default, so
    // schemaVersion-1 data and snapshots written before specs existed stay valid.
    specs: z.array(specRowSchema).max(MAX_SPEC_ROWS).default([]),
    // Phase 3.2 (D32-1): variants, optional with an empty default for the same reason. With variants, price is the lowest variant
    // price and stockQuantity their sum.
    variants: z.array(storefrontVariantSchema).max(MAX_VARIANTS_PER_PRODUCT).default([]),
    // Phase 3.3 (D33-1): shipping weight in grams, null = unknown. Optional with a null default, so older snapshots stay valid.
    weightGrams: z.number().int().min(0).max(1_000_000).nullable().default(null),
    // The extra gallery images after `image` (at most five). OPTIONAL WITHOUT a default and absent when there are none, so the data and
    // content hash of a product without a gallery are byte-for-byte what they were before.
    gallery: z.array(mediaRefSchema).max(5).optional(),
    // A running flash deal (campaigns): NEVER in a snapshot; laid over the published data per request (modules/campaigns withDeals) with
    // `price`/`compareAtPrice` already discounted. Optional without a default, so snapshots and their content hash are unchanged.
    deal: z
      .object({
        percent: z.number().int().min(1).max(90),
        endsAt: z.string().max(40),
        title: z.string().max(60),
        occasion: z.enum(["YALDA", "BLACK_FRIDAY", "NOWRUZ", "GENERAL"]),
      })
      .strict()
      .optional(),
  })
  .strict();

export const storefrontDataSchema = z
  .object({
    schemaVersion: z.literal(STOREFRONT_SCHEMA_VERSION),
    template: z.object({ key: z.string().regex(/^[a-z][a-z0-9-]{0,39}$/), version: z.number().int().min(1) }).strict(),
    store: storefrontStoreSchema,
    pages: z.array(storefrontPageSchema).max(20),
    categories: z.array(storefrontCategorySchema).max(50),
    products: z.array(storefrontProductSchema).max(500),
    posts: z.array(storefrontPostSchema).max(50).optional(),
    /** Images referenced by sections (hero/imageText `imageId`), keyed by media id. Relative keys only. */
    images: z.record(id, mediaRefSchema).default({}),
  })
  .strict()
  .superRefine((d, ctx) => {
    const categoryIds = new Set(d.categories.map((c) => c.id));
    d.products.forEach((p, i) => {
      if (p.categoryId !== null && !categoryIds.has(p.categoryId)) {
        ctx.addIssue({ code: "custom", path: ["products", i, "categoryId"], message: "unknown category" });
      }
    });
    if (Object.keys(d.images).length > 60) ctx.addIssue({ code: "custom", path: ["images"], message: "too many images" });
    const dup = (xs: string[]) => new Set(xs).size !== xs.length;
    if (dup(d.pages.map((p) => p.type))) ctx.addIssue({ code: "custom", path: ["pages"], message: "duplicate page type" });
    if (dup(d.products.map((p) => p.slug))) ctx.addIssue({ code: "custom", path: ["products"], message: "duplicate product slug" });
    if (dup((d.posts ?? []).map((p) => p.slug))) ctx.addIssue({ code: "custom", path: ["posts"], message: "duplicate post slug" });
    if (dup(d.categories.map((c) => c.slug))) ctx.addIssue({ code: "custom", path: ["categories"], message: "duplicate category slug" });
  });

export type StorefrontData = z.infer<typeof storefrontDataSchema>;
export type { PageSection };
export type StorefrontStore = z.infer<typeof storefrontStoreSchema>;
export type StorefrontPage = z.infer<typeof storefrontPageSchema>;
export type StorefrontCategory = z.infer<typeof storefrontCategorySchema>;
export type StorefrontPost = z.infer<typeof storefrontPostSchema>;
export type StorefrontProduct = z.infer<typeof storefrontProductSchema>;
export type StorefrontVariant = z.infer<typeof storefrontVariantSchema>;

/** Phase 3.2: the product has variants at different prices, so `price` is the lowest and reads "from" ("از"). */
export function hasPriceRange(product: Pick<StorefrontProduct, "price" | "variants">): boolean {
  return product.variants.some((v) => v.price !== product.price);
}

/**
 * The discount shown next to the price on a product card or page: for a product with variants, that of the variant with the lowest price
 * (the price shown); null when there is none.
 */
export function productDiscount(product: Pick<StorefrontProduct, "price" | "compareAtPrice" | "variants">): { compareAt: number; percent: number } | null {
  if (product.variants.length === 0) return discountOf(product.price, product.compareAtPrice);
  const cheapest = product.variants.reduce((a, b) => (b.price < a.price ? b : a));
  return discountOf(cheapest.price, cheapest.compareAtPrice);
}

/** The price as every theme prints it: "۱۲۵٬۰۰۰ تومان", or "از ۱۲۵٬۰۰۰ تومان" for a price range. */
export function productPriceLabel(product: Pick<StorefrontProduct, "price" | "variants">): string {
  return (hasPriceRange(product) ? "از " : "") + formatToman(product.price);
}

