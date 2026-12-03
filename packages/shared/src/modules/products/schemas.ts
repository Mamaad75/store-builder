import { z } from "zod";
import { MAX_WEIGHT_GRAMS } from "../checkout/checkout.js";
import { MAX_PRICE_TOMAN, parseIntegerInput } from "@store-builder/shared/lib/money";
import { specsInputSchema } from "@store-builder/shared/lib/product-specs";
import { SLUG_MAX, normalizeFa, normalizeFaText, slugify } from "@store-builder/shared/lib/text";
import { PRODUCT_STATUSES } from "./status.js";

export const MAX_PRODUCTS_PER_STORE = 500;
export const MAX_STOCK_QUANTITY = 1_000_000;
export const PRODUCT_PAGE_SIZE_DEFAULT = 20;
export const PRODUCT_PAGE_SIZE_MAX = 50;

const intField = (min: number, max: number, message: string) =>
  z.preprocess(
    (v) => (typeof v === "string" ? parseIntegerInput(v) : v),
    z.number({ error: message }).int(message).min(min, message).max(max, message),
  );

const name = z
  .string({ error: "نام محصول را وارد کنید" })
  .transform(normalizeFa)
  .pipe(z.string().min(1, "نام محصول را وارد کنید").max(120, "نام محصول حداکثر ۱۲۰ کاراکتر است"));

const description = z
  .string({ error: "توضیحات نامعتبر است" })
  .transform(normalizeFaText)
  .pipe(z.string().max(5000, "توضیحات حداکثر ۵۰۰۰ کاراکتر است"));

const price = intField(0, MAX_PRICE_TOMAN, "قیمت باید عدد صحیح بین ۰ تا ۱٬۰۰۰٬۰۰۰٬۰۰۰ تومان باشد");
/**
 * The price before discount (struck through on the storefront). Null = none. It must be HIGHER than the price; the check runs on the
 * combined values (createProductSchema below, and updateProduct against the stored price).
 */
export const COMPARE_AT_MESSAGE = "قیمت قبل از تخفیف باید عدد صحیح و بیشتر از قیمت فعلی باشد";
const compareAtPrice = z.union([intField(1, MAX_PRICE_TOMAN, COMPARE_AT_MESSAGE), z.null()], { error: COMPARE_AT_MESSAGE });
export const compareAtValid = (price: number, compareAt: number | null | undefined) => compareAt == null || compareAt > price;
const stockQuantity = intField(0, MAX_STOCK_QUANTITY, "موجودی باید عدد صحیح بین ۰ تا ۱٬۰۰۰٬۰۰۰ باشد");
/** Phase 3.3: shipping weight in grams (null = unknown; weight-based shipping then counts the method's default). */
const WEIGHT_MESSAGE = "وزن باید عدد صحیح بین ۰ تا ۱٬۰۰۰٬۰۰۰ گرم باشد";
// A union reports ONE generic "Invalid input" when no branch fits, so the Persian message is given to the union itself.
const weightGrams = z.union([intField(0, MAX_WEIGHT_GRAMS, WEIGHT_MESSAGE), z.null()], { error: WEIGHT_MESSAGE });

/** Blank => no value (auto-generate / keep current). Otherwise sanitised to the canonical slug. */
const slug = z
  .string({ error: "آدرس محصول نامعتبر است" })
  .transform((s) => s.trim())
  .pipe(z.string().max(200, "آدرس محصول بیش از حد طولانی است"))
  .transform((s) => (s === "" ? undefined : slugify(s, "")))
  .refine((s) => s === undefined || (s.length >= 1 && s.length <= SLUG_MAX), {
    message: "آدرس محصول باید شامل حروف یا عدد باشد و حداکثر ۸۰ کاراکتر باشد",
  });

const categoryId = z
  .union([z.string().max(64), z.null()])
  .transform((v) => (v === null || v === "" ? null : v));

export const createProductSchema = z
  .object({
    name,
    description: description.optional().default(""),
    price,
    compareAtPrice: compareAtPrice.optional().default(null),
    stockQuantity: stockQuantity.optional().default(0),
    weightGrams: weightGrams.optional().default(null),
    categoryId: categoryId.optional().default(null),
    slug: slug.optional(),
    specs: specsInputSchema.optional().default([]),
  })
  .strict()
  .refine((d) => compareAtValid(d.price, d.compareAtPrice), { path: ["compareAtPrice"], message: COMPARE_AT_MESSAGE });

/** Whitelist of editable fields. `status` is intentionally absent: it changes only via changeProductStatus. */
export const updateProductSchema = z
  .object({
    name: name.optional(),
    description: description.optional(),
    price: price.optional(),
    compareAtPrice: compareAtPrice.optional(),
    stockQuantity: stockQuantity.optional(),
    weightGrams: weightGrams.optional(),
    categoryId: categoryId.optional(),
    slug: slug.optional(),
    // Absent = leave the stored specs exactly as they are (even if invalid). Present = an explicit replacement ([] = clear).
    specs: specsInputSchema.optional(),
    confirmSlugChange: z.boolean().optional(),
  })
  .strict();

export const statusSchema = z.enum(PRODUCT_STATUSES, { error: "وضعیت نامعتبر است" });

/** Re-validated when a product is activated (guards against rows that predate current rules). */
export const activationSchema = z.object({
  name: z.string().min(1, "نام محصول را وارد کنید"),
  slug: z.string().min(1, "آدرس محصول را وارد کنید"),
  price: z.number().int().min(0).max(MAX_PRICE_TOMAN, "قیمت نامعتبر است"),
});

export const productListParamsSchema = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.string().max(64).optional(), // category id or "none"
  status: z.enum(PRODUCT_STATUSES).optional(),
  page: z.coerce.number().int().min(1).max(100_000).optional(),
  pageSize: z.coerce.number().int().min(1).max(PRODUCT_PAGE_SIZE_MAX).optional(),
});

export interface ProductListParams {
  q?: string;
  category?: string;
  status?: (typeof PRODUCT_STATUSES)[number];
  page: number;
  pageSize: number;
}

/** Lenient: each invalid or missing parameter falls back to its default instead of failing the page. */
export function parseProductListParams(raw: Record<string, string | string[] | undefined>): ProductListParams {
  const first = (k: string) => (Array.isArray(raw[k]) ? raw[k]?.[0] : raw[k]);
  const out: ProductListParams = { page: 1, pageSize: PRODUCT_PAGE_SIZE_DEFAULT };
  const shape = productListParamsSchema.shape;
  const q = shape.q.safeParse(first("q"));
  if (q.success && q.data) out.q = q.data;
  const category = shape.category.safeParse(first("category"));
  if (category.success && category.data) out.category = category.data;
  const status = shape.status.safeParse(first("status"));
  if (status.success && status.data) out.status = status.data;
  const page = shape.page.safeParse(first("page"));
  if (page.success && page.data) out.page = page.data;
  const pageSize = shape.pageSize.safeParse(first("pageSize"));
  if (pageSize.success && pageSize.data) out.pageSize = pageSize.data;
  return out;
}

export type CreateProductInput = z.output<typeof createProductSchema>;
export type UpdateProductInput = z.output<typeof updateProductSchema>;
