import { describe, expect, it } from "vitest";
import { ImportFormatError, UNLIMITED_STOCK, cellInt, importItemSchema, mapMixinExport, optionNameFor, type SourceSheet } from "./import.js";

/** The two sheets of a Mixin product export, with its real column titles (values invented). */
const MAIN_HEADER = ["شناسه", "نام", "نام انگلیسی", "شناسه دسته اصلی", "نام دسته اصلی", "شناسه برند", "نام برند", "تنوع", "قیمت (تومان)", "قیمت قبل از تخفیف (تومان)", "موجودی", "نوع موجودی", "فعال بودن", "گارانتی", "پیشنهاد ویژه", "قیمت هر عدد", "تعداد در بسته", "محصول مجازی", "طول", "عرض", "ارتفاع", "وزن", "زمان آماده سازی (روز)", "بارکد", "حداکثر قابل سفارش", "حداقل قابل سفارش", "شناسه کالا", "عنوان سئو", "توضیحات سئو", "قیمت‌گذاری پویا"];
const VAR_HEADER = ["شناسه محصول", "شناسه تنوع", "نام", "تنوع", "تنوع پیش فرض", "قیمت (تومان)", "قیمت قبل از تخفیف (تومان)", "موجودی", "طول", "عرض", "ارتفاع", "وزن", "زمان آماده سازی (روز)", "بارکد", "شناسه کالا", "قیمت‌گذاری پویا"];
const product = (o: { id: number; name: string; cat?: string; brand?: string; variants?: 0 | 1; price: number; before?: number | null; stock?: number; type?: string; active?: number; weight?: number | null; seo?: string }) =>
  [o.id, o.name, "", 1, o.cat ?? "تجهیزات", null, o.brand ?? "", o.variants ?? 0, o.price, o.before ?? null, o.stock ?? 0, o.type ?? "محدود", o.active ?? 1, "None", 0, o.price, 1, 0, null, null, null, o.weight ?? null, 0, "", null, null, "", `خرید ${o.name}`, o.seo ?? "", 0];
const variant = (pid: number, label: string, price: number, before: number | null, stock: number) => [pid, 1, "x", label, 0, price, before, stock, null, null, null, null, 0, "", "", 0];

const workbook = (products: unknown[][], variants: unknown[][] = []): SourceSheet[] => [
  { name: "همه محصولات", rows: [MAIN_HEADER, ...products] as SourceSheet["rows"] },
  { name: "محصولات تنوع دار", rows: [VAR_HEADER, ...variants] as SourceSheet["rows"] },
];

describe("mapMixinExport", () => {
  it("maps a plain product: name, category, brand, price before discount, stock, weight, SEO description, active", () => {
    const m = mapMixinExport(workbook([product({ id: 456, name: " تراول ماگ  ۶۰۰ میل ", cat: "شات و ماگ قهوه", brand: "بمباس", price: 2_780_000, before: 3_000_000, stock: 4, weight: 450, seo: "ماگ دوجداره" })]));
    expect(m.problems).toEqual([]);
    expect(m.items).toEqual([{ row: 2, name: "تراول ماگ ۶۰۰ میل", category: "شات و ماگ قهوه", price: 2_780_000, compareAtPrice: 3_000_000, stockQuantity: 4, active: true, weightGrams: 450, description: "ماگ دوجداره", brand: "بمباس", variants: [] }]);
    expect(importItemSchema.safeParse(m.items[0]).success).toBe(true);
  });

  it("stock types: نامحدود -> a large stock, ناموجود / تماس بگیرید -> 0; inactive -> draft; each counted in the notes", () => {
    const m = mapMixinExport(workbook([
      product({ id: 1, name: "a", price: 10, stock: 0, type: "نامحدود" }),
      product({ id: 2, name: "b", price: 10, stock: 7, type: "ناموجود" }),
      product({ id: 3, name: "c", price: 10, stock: 7, type: "تماس بگیرید", active: 0 }),
    ]));
    expect(m.items.map((i) => [i.stockQuantity, i.active])).toEqual([[UNLIMITED_STOCK, true], [0, true], [0, false]]);
    expect(m.notes.join(" ")).toMatch(/نامحدود[\s\S]*ناموجود[\s\S]*غیرفعال/);
  });

  it("variants: labels split into options named from their values; per-variant price before discount; a duplicate is reported", () => {
    const m = mapMixinExport(workbook(
      [product({ id: 4, name: "استند", variants: 1, price: 1_870_000 }), product({ id: 5, name: "قهوه", variants: 1, price: 679_000, type: "نامحدود" })],
      [
        variant(4, "51", 1_870_000, 2_200_000, 10), variant(4, "58", 1_980_000, 1_000, 9992),
        variant(5, "دون قهوه / 250 گرم", 679_000, null, 0), variant(5, "فرنچ پرس / 250 گرم", 690_000, null, 0), variant(5, "دون قهوه / 250 گرم", 1, null, 0),
      ],
    ));
    const [stand, coffee] = m.items;
    expect(stand!.variants).toEqual([
      { options: [{ name: "سایز", value: "51" }], price: 1_870_000, compareAtPrice: 2_200_000, stockQuantity: 10 },
      { options: [{ name: "سایز", value: "58" }], price: 1_980_000, compareAtPrice: null, stockQuantity: 9992 }, // 1,000 is below the price: dropped
    ]);
    expect(coffee!.variants.map((v) => v.options)).toEqual([
      [{ name: "نوع", value: "دون قهوه" }, { name: "مقدار", value: "250 گرم" }],
      [{ name: "نوع", value: "فرنچ پرس" }, { name: "مقدار", value: "250 گرم" }],
    ]);
    expect(coffee!.variants.every((v) => v.stockQuantity === UNLIMITED_STOCK)).toBe(true); // the product's stock type applies
    expect(m.problems).toEqual([expect.objectContaining({ sheet: "محصولات تنوع دار", row: 6, message: expect.stringContaining("تکراری") })]);
    for (const i of m.items) expect(importItemSchema.safeParse(i).success).toBe(true);
  });

  it("the same name twice gets a number, so a second import updates each; empty lines are skipped; a bad price is a problem", () => {
    const m = mapMixinExport(workbook([product({ id: 1, name: "شات", price: 10 }), [], product({ id: 2, name: "شات", price: 20 }), product({ id: 3, name: "بد", price: -1 }), product({ id: 4, name: "", price: 5 })]));
    expect(m.items.map((i) => i.name)).toEqual(["شات", "شات (۲)"]);
    expect(m.problems.map((p) => p.row)).toEqual([5, 6]);
  });

  it("refuses a file that is not a Mixin product export", () => {
    expect(() => mapMixinExport([{ name: "Sheet1", rows: [["title", "cost"], ["x", 1]] }])).toThrow(ImportFormatError);
    expect(() => mapMixinExport([])).toThrow(ImportFormatError);
  });
});

describe("helpers", () => {
  it("option names from values", () => {
    expect(optionNameFor(["250 گرم", "1 کیلو", "500 گرم"])).toBe("مقدار");
    expect(optionNameFor(["51", "58"])).toBe("سایز");
    expect(optionNameFor(["مشکی", "سفید"])).toBe("رنگ");
    expect(optionNameFor(["دون قهوه", "ترک"])).toBe("نوع");
  });
  it("whole numbers from cells", () => {
    expect([cellInt(12), cellInt("۱۲٬۰۰۰"), cellInt("1,250"), cellInt(""), cellInt(null), cellInt("abc"), cellInt(12.6)]).toEqual([12, 12000, 1250, null, null, null, 13]);
  });
});
