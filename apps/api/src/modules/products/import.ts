import { normalizeFa } from "@store-builder/shared/lib/text";
import { importBatchSchema, importItemSchema, type ImportItem, type ImportOutcome } from "@store-builder/shared/modules/products/import";
import { CatalogLimitError, ValidationError } from "@store-builder/shared/modules/stores/errors";
import { PlanLimitError, planLimitMessage } from "@store-builder/shared/modules/billing/errors";
import type { StoreRole } from "@store-builder/shared/modules/access/permissions";
import { log } from "../../lib/log.js";
import { createCategoryService } from "../categories/categories.api.js";
import { createInventoryService } from "../inventory/inventory.api.js";
import { parseStoreId } from "../stores/service.js";
import { ProductRepository } from "./repository.js";
import { changeProductStatus, createProduct, getProduct, updateProduct } from "./service.js";

/**
 * Product import from a spreadsheet (modules/products/import in the shared package maps the file; this applies one batch). Every item
 * goes through the SAME services as the panel (validation, limits, plan, store lock, revision, price links), one by one, so a bad row
 * fails alone and is reported by its source row.
 *
 *  - A product with exactly the same name (and only one) is UPDATED: price, price before discount, stock, and the variants when the file
 *    has them. Its name, description, images, category and status are the merchant's and stay as they are.
 *  - Otherwise it is CREATED with its category (created by name when missing), brand as a specification row, variants, and made active
 *    when the source says so.
 */

/** The first message of a domain error, for the report. Anything else is logged and reported generically. */
function messageOf(e: unknown): string {
  if (e instanceof PlanLimitError) return planLimitMessage(e);
  if (e instanceof CatalogLimitError) return `هر فروشگاه حداکثر ${e.limit.toLocaleString("fa-IR")} ${e.kind === "category" ? "دسته" : "محصول"} می‌تواند داشته باشد.`;
  if (e instanceof ValidationError) {
    const first = Object.values(e.fieldErrors).flat()[0];
    return first ?? e.message;
  }
  if (e instanceof Error && e.name !== "Error" && /[؀-ۿ]/.test(e.message)) return e.message; // the platform's Persian errors
  log.warn("products.import_item_failed", { errorClass: e instanceof Error ? e.name : "UnknownError" });
  return "خطای پیش‌بینی‌نشده؛ این ردیف را دوباره امتحان کنید.";
}

export async function importProducts(a: { storeId: string; ownerId: string; role?: StoreRole }, body: unknown): Promise<{ outcomes: ImportOutcome[] }> {
  const sid = parseStoreId(a.storeId);
  const batch = importBatchSchema.safeParse(body);
  if (!batch.success) throw new ValidationError({ items: [`هر درخواست باید بین ۱ تا ۲۰ ردیف داشته باشد.`] });

  const categories = createCategoryService();
  const inventory = createInventoryService();
  const scope = { storeId: sid, ownerId: a.ownerId, role: a.role };
  let byName: Map<string, string> | null = null;
  const categoryId = async (name: string | null, warnings: string[]): Promise<string | null> => {
    if (!name) return null;
    byName ??= new Map((await categories.list(a.ownerId, sid)).map((c) => [normalizeFa(c.name), c.id]));
    const key = normalizeFa(name);
    const known = byName.get(key);
    if (known) return known;
    try {
      const { id } = await categories.create(a.ownerId, sid, { name });
      byName.set(key, id);
      return id;
    } catch (e) {
      warnings.push(`دسته‌ی «${name}» ساخته نشد (${messageOf(e)})؛ محصول بدون دسته ثبت شد.`);
      return null;
    }
  };

  const outcomes: ImportOutcome[] = [];
  for (const raw of batch.data.items) {
    const parsed = importItemSchema.safeParse(raw);
    const row = typeof (raw as { row?: unknown })?.row === "number" ? (raw as { row: number }).row : 0;
    const rawName = typeof (raw as { name?: unknown })?.name === "string" ? String((raw as { name: string }).name).slice(0, 120) : "";
    if (!parsed.success) {
      outcomes.push({ row, name: rawName, result: "failed", error: parsed.error.issues[0]?.message ?? "ردیف نامعتبر است" });
      continue;
    }
    const item = parsed.data;
    try {
      outcomes.push(await applyItem(item));
    } catch (e) {
      const limit = e instanceof PlanLimitError || (e instanceof CatalogLimitError && (e as { kind?: string }).kind !== "category");
      outcomes.push({ row: item.row, name: item.name, result: "failed", error: messageOf(e), ...(limit ? { limit: true as const } : {}) });
    }
  }
  return { outcomes };

  async function applyItem(item: ImportItem): Promise<ImportOutcome> {
    const warnings: string[] = [];
    const same = await new ProductRepository(a.ownerId).idsByName(sid, item.name, 2);
    if (same.length > 1) return { row: item.row, name: item.name, result: "failed", error: "چند محصول با همین نام در فروشگاه هست؛ این ردیف را دستی به‌روز کنید." };

    if (same.length === 1) {
      const id = same[0]!;
      const current = await getProduct(a.ownerId, sid, id);
      if (item.variants.length > 0) {
        await inventory.replaceVariants(scope, id, { variants: item.variants });
      } else if (current._count.variants > 0) {
        warnings.push("محصول فعلی تنوع دارد ولی در فایل تنوعی نیست؛ تنوع‌ها دست نخورد.");
      } else if (current._count.priceLinks > 0) {
        await updateProduct(a.ownerId, sid, id, { stockQuantity: item.stockQuantity });
        warnings.push("قیمت این محصول به نرخ دلار یا طلا متصل است؛ فقط موجودی به‌روز شد.");
      } else {
        await updateProduct(a.ownerId, sid, id, { price: item.price, compareAtPrice: item.compareAtPrice, stockQuantity: item.stockQuantity });
      }
      return { row: item.row, name: item.name, result: "updated", productId: id, warnings };
    }

    const product = await createProduct(a.ownerId, sid, {
      name: item.name,
      description: item.description,
      price: item.price,
      compareAtPrice: item.variants.length ? null : item.compareAtPrice,
      stockQuantity: item.variants.length ? 0 : item.stockQuantity,
      weightGrams: item.weightGrams,
      categoryId: await categoryId(item.category, warnings),
      specs: item.brand ? [{ label: "برند", value: item.brand }] : [],
    });
    let complete = true;
    if (item.variants.length) {
      try {
        await inventory.replaceVariants(scope, product.id, { variants: item.variants });
      } catch (e) {
        complete = false;
        warnings.push(`تنوع‌ها وارد نشد (${messageOf(e)})؛ محصول پیش‌نویس ماند.`);
      }
    }
    if (item.active && complete) {
      try {
        await changeProductStatus(a.ownerId, sid, product.id, "ACTIVE");
      } catch (e) {
        warnings.push(`فعال نشد (${messageOf(e)})؛ پیش‌نویس ماند.`);
      }
    }
    return { row: item.row, name: item.name, result: "created", productId: product.id, warnings };
  }
}
