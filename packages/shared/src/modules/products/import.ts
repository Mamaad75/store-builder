import { z } from "zod";
import { MAX_PRICE_TOMAN } from "../../lib/money.js";
import { normalizeFa, normalizeFaText } from "../../lib/text.js";
import { MAX_WEIGHT_GRAMS } from "../checkout/checkout.js";
import { MAX_OPTIONS, MAX_VARIANTS_PER_PRODUCT, optionsKeyOf } from "../inventory/variants.js";
import { MAX_STOCK_QUANTITY } from "./schemas.js";

/**
 * Importing products from a spreadsheet (decided 2026-12-03). The first supported format is the product export of Mixin (میکسین): a
 * workbook with the sheet «همه محصولات» (one row per product) and, when products have variants, «محصولات تنوع دار» (one row per variant).
 * The browser reads the file and maps it here (pure, shared with the tests); the API receives the mapped items in small batches and
 * validates every one again (importItemSchema). An existing product with exactly the same name is UPDATED (price, price before discount,
 * stock, variants, category, active) instead of duplicated, so importing the same file again synchronises prices and stock.
 */

export const IMPORT_BATCH_SIZE = 20;
/** "نامحدود" stock in the source: we have no unlimited stock, so it becomes this many (the merchant can lower it). */
export const UNLIMITED_STOCK = 1000;

const name = z.string().transform(normalizeFa).pipe(z.string().min(1, "نام محصول خالی است").max(120, "نام محصول بیش از ۱۲۰ نویسه است"));
const money = (label: string) => z.number({ error: `${label} عدد نیست` }).int(`${label} باید عدد صحیح باشد`).min(0, `${label} منفی است`).max(MAX_PRICE_TOMAN, `${label} بیش از حد بزرگ است`);
const stock = z.number().int().min(0).max(MAX_STOCK_QUANTITY);
const optionText = (max: number) => z.string().transform(normalizeFa).pipe(z.string().min(1).max(max));

export const importVariantSchema = z
  .object({
    options: z.array(z.object({ name: optionText(30), value: optionText(40) }).strict()).min(1).max(MAX_OPTIONS),
    price: money("قیمت تنوع"),
    compareAtPrice: money("قیمت قبل از تخفیف تنوع").nullable(),
    stockQuantity: stock,
  })
  .strict();

export const importItemSchema = z
  .object({
    /** The row in the source file (for the report); 1-based, the header is row 1. */
    row: z.number().int().min(1).max(1_000_000),
    name,
    category: z.string().transform(normalizeFa).pipe(z.string().max(60)).nullable(),
    price: money("قیمت"),
    compareAtPrice: money("قیمت قبل از تخفیف").nullable(),
    stockQuantity: stock,
    active: z.boolean(),
    weightGrams: z.number().int().min(0).max(MAX_WEIGHT_GRAMS).nullable(),
    description: z.string().transform(normalizeFaText).pipe(z.string().max(5000)),
    brand: z.string().transform(normalizeFa).pipe(z.string().max(80)).nullable(),
    variants: z.array(importVariantSchema).max(MAX_VARIANTS_PER_PRODUCT),
  })
  .strict();
export type ImportItem = z.output<typeof importItemSchema>;
export type ImportItemInput = z.input<typeof importItemSchema>;

export const importBatchSchema = z.object({ items: z.array(z.unknown()).min(1).max(IMPORT_BATCH_SIZE) }).strict();

/** What happened to one item of a batch (by its source row). */
export type ImportOutcome = { row: number; name: string } & (
  | { result: "created" | "updated"; productId: string; warnings: string[] }
  | { result: "failed"; error: string; /** The store's product limit (plan or platform) is reached: the rest of the file would fail too. */ limit?: true }
);

// ---------------------------------------------------------------------------------------------------------------------------------
// Mixin export -> items

export type SheetCell = string | number | boolean | null;
export interface SourceSheet {
  name: string;
  rows: SheetCell[][];
}

export interface MappedImport {
  format: "mixin";
  items: ImportItemInput[];
  /** Rows that cannot be imported, with the reason (they are left out of `items`). */
  problems: { sheet: string; row: number; message: string }[];
  /** Notes about values that were adapted (counted, shown before importing). */
  notes: string[];
}

export class ImportFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImportFormatError";
  }
}

const H = {
  id: "شناسه",
  name: "نام",
  category: "نام دسته اصلی",
  brand: "نام برند",
  hasVariants: "تنوع",
  price: "قیمت (تومان)",
  compareAt: "قیمت قبل از تخفیف (تومان)",
  stock: "موجودی",
  stockType: "نوع موجودی",
  active: "فعال بودن",
  weight: "وزن",
  seoDescription: "توضیحات سئو",
} as const;
const V = { productId: "شناسه محصول", variant: "تنوع", price: "قیمت (تومان)", compareAt: "قیمت قبل از تخفیف (تومان)", stock: "موجودی" } as const;

const cleanHeader = (c: SheetCell) => normalizeFa(String(c ?? "")).replace(/‌/g, " ").replace(/\s+/g, " ").trim();
const headerIndex = (header: SheetCell[]) => {
  const map = new Map<string, number>();
  header.forEach((c, i) => {
    const k = cleanHeader(c);
    if (k && !map.has(k)) map.set(k, i);
  });
  return (title: string) => map.get(cleanHeader(title));
};

const str = (c: SheetCell | undefined): string => {
  if (c === null || c === undefined) return "";
  const s = String(c).trim();
  return s === "None" || s === "null" ? "" : s;
};
/** A whole number from a cell (numbers, or text with Persian/Arabic digits and separators); null when empty or not a number. */
export function cellInt(c: SheetCell | undefined): number | null {
  if (typeof c === "number") return Number.isFinite(c) ? Math.round(c) : null;
  const s = str(c)
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[,٬،\s]/g, "");
  if (!s || !/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Math.round(Number(s));
}
const truthy = (c: SheetCell | undefined) => c === true || cellInt(c) === 1 || str(c) === "بله";

const WEIGHT_RE = /(\d|[۰-۹])\s*(گرم|گرمی|کیلو|کیلوگرم|کیلویی|میل|میلی|لیتر|سی ?سی|cc|ml|g|kg)\b|^(\d|[۰-۹])+\s*(گرم|کیلو|میل)/i;
const SIZE_RE = /^(\d|[۰-۹])+(\.\d+)?$|^(XS|S|M|L|XL|XXL|XXXL|\d?XL)$/i;
const COLORS = new Set(["مشکی", "سفید", "قرمز", "آبی", "سبز", "زرد", "نارنجی", "بنفش", "صورتی", "قهوه ای", "قهوه‌ای", "طوسی", "خاکستری", "کرم", "طلایی", "نقره ای", "نقره‌ای", "مسی", "سرمه ای", "سرمه‌ای", "بژ", "شیری", "استیل", "رزگلد", "یاسی", "فیروزه ای", "فیروزه‌ای"]);

/** A name for one option position from its values (the export has values only): مقدار / سایز / رنگ, else نوع. */
export function optionNameFor(values: string[]): string {
  const vs = values.map((v) => normalizeFa(v).trim()).filter(Boolean);
  if (vs.length && vs.every((v) => WEIGHT_RE.test(v))) return "مقدار";
  if (vs.length && vs.every((v) => SIZE_RE.test(v))) return "سایز";
  if (vs.length && vs.every((v) => COLORS.has(v))) return "رنگ";
  return "نوع";
}

/**
 * The Mixin workbook as import items. Throws ImportFormatError when the file is not a Mixin product export (the panel says what was
 * expected). Rows that cannot be imported are reported in `problems`; values adapted to the platform are summarised in `notes`.
 */
export function mapMixinExport(sheets: SourceSheet[]): MappedImport {
  const main = sheets.find((s) => cleanHeader(s.name) === cleanHeader("همه محصولات")) ?? sheets[0];
  if (!main || main.rows.length === 0) throw new ImportFormatError("فایل خالی است.");
  const col = headerIndex(main.rows[0] ?? []);
  for (const required of [H.name, H.price] as const) {
    if (col(required) === undefined) throw new ImportFormatError(`ستون «${required}» در برگه‌ی اول پیدا نشد. فایل خروجی محصولات میکسین را انتخاب کنید.`);
  }
  const at = (row: SheetCell[], title: string) => {
    const i = col(title);
    return i === undefined ? undefined : row[i];
  };

  // variants, grouped by the product's id in the source
  const variantSheet = sheets.find((s) => s !== main && cleanHeader(s.name) === cleanHeader("محصولات تنوع دار"));
  const variantsBy = new Map<string, { row: number; label: string; price: number | null; compareAt: number | null; stock: number | null }[]>();
  const problems: MappedImport["problems"] = [];
  if (variantSheet && variantSheet.rows.length > 1) {
    const vcol = headerIndex(variantSheet.rows[0] ?? []);
    if (vcol(V.productId) === undefined || vcol(V.variant) === undefined || vcol(V.price) === undefined) {
      problems.push({ sheet: variantSheet.name, row: 1, message: "ستون‌های برگه‌ی تنوع‌ها شناخته نشد؛ تنوع‌ها وارد نمی‌شوند." });
    } else {
      const vat = (row: SheetCell[], t: string) => {
        const i = vcol(t);
        return i === undefined ? undefined : row[i];
      };
      variantSheet.rows.slice(1).forEach((row, i) => {
        const pid = str(vat(row, V.productId));
        if (!pid) return;
        const list = variantsBy.get(pid) ?? [];
        list.push({ row: i + 2, label: str(vat(row, V.variant)), price: cellInt(vat(row, V.price)), compareAt: cellInt(vat(row, V.compareAt)), stock: cellInt(vat(row, V.stock)) });
        variantsBy.set(pid, list);
      });
    }
  }

  const counts = { unlimited: 0, outOfStock: 0, callUs: 0, inactive: 0, variantsCut: 0, renamed: 0, compareDropped: 0 };
  const items: ImportItemInput[] = [];
  const seenNames = new Map<string, number>();
  main.rows.slice(1).forEach((row, i) => {
    const rowNo = i + 2;
    const rawName = normalizeFa(str(at(row, H.name))).replace(/\s+/g, " ").trim();
    if (!rawName && row.every((c) => str(c) === "")) return; // an empty line
    if (!rawName) return void problems.push({ sheet: main.name, row: rowNo, message: "نام محصول خالی است." });
    // The same name twice in one file: the second becomes «نام (۲)», so importing the file again updates each one, not one twice.
    const seen = (seenNames.get(rawName) ?? 0) + 1;
    seenNames.set(rawName, seen);
    const productName = seen === 1 ? rawName : `${rawName} (${seen.toLocaleString("fa-IR")})`;
    if (seen > 1) counts.renamed++;
    if (productName.length > 120) return void problems.push({ sheet: main.name, row: rowNo, message: "نام محصول بیش از ۱۲۰ نویسه است." });

    const price = cellInt(at(row, H.price));
    if (price === null || price < 0 || price > MAX_PRICE_TOMAN) return void problems.push({ sheet: main.name, row: rowNo, message: `قیمت «${rawName}» عدد معتبری نیست.` });
    let compareAt = cellInt(at(row, H.compareAt));
    if (compareAt !== null && (compareAt <= price || compareAt > MAX_PRICE_TOMAN)) {
      if (compareAt > 0) counts.compareDropped++;
      compareAt = null;
    }

    const stockType = normalizeFa(str(at(row, H.stockType)));
    let stockQuantity = Math.max(0, Math.min(MAX_STOCK_QUANTITY, cellInt(at(row, H.stock)) ?? 0));
    if (stockType === "نامحدود") {
      stockQuantity = UNLIMITED_STOCK;
      counts.unlimited++;
    } else if (stockType === "ناموجود") {
      stockQuantity = 0;
      counts.outOfStock++;
    } else if (stockType === "تماس بگیرید") {
      stockQuantity = 0;
      counts.callUs++;
    }

    const activeCell = at(row, H.active);
    const active = activeCell === undefined || str(activeCell) === "" ? true : truthy(activeCell);
    if (!active) counts.inactive++;
    const weight = cellInt(at(row, H.weight));
    const category = normalizeFa(str(at(row, H.category))).slice(0, 60) || null;
    const brand = normalizeFa(str(at(row, H.brand))).slice(0, 80) || null;
    const description = normalizeFaText(str(at(row, H.seoDescription))).slice(0, 5000);

    // variants: "دون قهوه / 250 گرم" -> two options; names from the values of each position
    const source = variantsBy.get(str(at(row, H.id))) ?? [];
    let variants: ImportItemInput["variants"] = [];
    if (source.length > 0) {
      const parts = source.map((v) => v.label.split(/\s+\/\s+|\//).map((p) => p.trim()).filter(Boolean));
      const depth = Math.max(...parts.map((p) => p.length));
      if (depth > MAX_OPTIONS || parts.some((p) => p.length !== depth || p.some((x) => x.length > 40))) {
        problems.push({ sheet: variantSheet!.name, row: source[0]!.row, message: `تنوع‌های «${rawName}» قابل تبدیل نیستند (بیش از ${MAX_OPTIONS} ویژگی یا نام نامعتبر)؛ محصول بدون تنوع وارد می‌شود.` });
      } else {
        const names = Array.from({ length: depth }, (_, k) => optionNameFor(parts.map((p) => p[k]!)));
        // the same name twice (e.g. two «نوع»): numbered, so every option of a product has its own name
        const unique = names.map((n, k) => (names.indexOf(n) === k && names.lastIndexOf(n) === k ? n : `${n} ${(k + 1).toLocaleString("fa-IR")}`));
        const seenKeys = new Set<string>();
        for (const [k, v] of source.entries()) {
          const options = parts[k]!.map((value, j) => ({ name: unique[j]!, value }));
          const key = optionsKeyOf(options);
          if (seenKeys.has(key)) {
            problems.push({ sheet: variantSheet!.name, row: v.row, message: `تنوع تکراری «${v.label}» برای «${rawName}» نادیده گرفته شد.` });
            continue;
          }
          seenKeys.add(key);
          const vp = v.price;
          if (vp === null || vp < 0 || vp > MAX_PRICE_TOMAN) {
            problems.push({ sheet: variantSheet!.name, row: v.row, message: `قیمت تنوع «${v.label}» از «${rawName}» عدد معتبری نیست؛ این تنوع وارد نمی‌شود.` });
            continue;
          }
          const vc = v.compareAt !== null && v.compareAt > vp && v.compareAt <= MAX_PRICE_TOMAN ? v.compareAt : null;
          // unlimited / out of stock apply to the variants too (Mixin keeps the type on the product)
          const vs = stockType === "نامحدود" ? UNLIMITED_STOCK : stockType === "ناموجود" || stockType === "تماس بگیرید" ? 0 : Math.max(0, Math.min(MAX_STOCK_QUANTITY, v.stock ?? 0));
          variants.push({ options, price: vp, compareAtPrice: vc, stockQuantity: vs });
        }
        if (variants.length > MAX_VARIANTS_PER_PRODUCT) {
          counts.variantsCut++;
          problems.push({ sheet: variantSheet!.name, row: source[0]!.row, message: `«${rawName}» ${variants.length.toLocaleString("fa-IR")} تنوع دارد؛ فقط ${MAX_VARIANTS_PER_PRODUCT.toLocaleString("fa-IR")} تای اول وارد می‌شود.` });
          variants = variants.slice(0, MAX_VARIANTS_PER_PRODUCT);
        }
      }
    }

    items.push({
      row: rowNo,
      name: productName,
      category,
      price,
      compareAtPrice: compareAt,
      stockQuantity,
      active,
      weightGrams: weight !== null && weight > 0 && weight <= MAX_WEIGHT_GRAMS ? weight : null,
      description,
      brand,
      variants,
    });
  });

  const fa = (n: number) => n.toLocaleString("fa-IR");
  const notes: string[] = [];
  if (counts.unlimited) notes.push(`${fa(counts.unlimited)} محصول موجودی «نامحدود» دارند؛ موجودی آن‌ها ${fa(UNLIMITED_STOCK)} ثبت می‌شود.`);
  if (counts.outOfStock + counts.callUs) notes.push(`${fa(counts.outOfStock + counts.callUs)} محصول «ناموجود» یا «تماس بگیرید» هستند؛ با موجودی صفر وارد می‌شوند.`);
  if (counts.inactive) notes.push(`${fa(counts.inactive)} محصول در میکسین غیرفعال‌اند و پیش‌نویس می‌مانند.`);
  if (counts.renamed) notes.push(`${fa(counts.renamed)} محصول نام تکراری داشتند؛ به نامشان شماره اضافه شد (مثلاً «… (۲)»).`);
  if (counts.compareDropped) notes.push(`${fa(counts.compareDropped)} «قیمت قبل از تخفیف» کمتر یا برابر قیمت بود و نادیده گرفته شد.`);
  return { format: "mixin", items, problems, notes };
}
