import { AxeBuilder } from "@axe-core/playwright";
import { makeXlsx } from "../src/make-xlsx";
import { apiSignUp, createLiveStore } from "./commerce";
import { db, expect, test, waitForHydration } from "./helpers";

/** Product import from a Mixin product export (synthetic file with Mixin's real sheet and column titles). */
const MAIN = ["شناسه", "نام", "نام انگلیسی", "شناسه دسته اصلی", "نام دسته اصلی", "شناسه برند", "نام برند", "تنوع", "قیمت (تومان)", "قیمت قبل از تخفیف (تومان)", "موجودی", "نوع موجودی", "فعال بودن", "وزن", "توضیحات سئو"];
const VARS = ["شناسه محصول", "شناسه تنوع", "نام", "تنوع", "تنوع پیش فرض", "قیمت (تومان)", "قیمت قبل از تخفیف (تومان)", "موجودی"];
const rand = () => Math.random().toString(36).slice(2, 7);

function mixinFile(tag: string, mugPrice: number) {
  return makeXlsx([
    {
      name: "همه محصولات",
      rows: [
        MAIN,
        [456, `تراول ماگ ${tag}`, "", 24, `شات و ماگ ${tag}`, null, "", 0, mugPrice, 3_000_000, 4, "محدود", 1, 450, "ماگ دوجداره"],
        [455, `تمپر ${tag}`, "", 11, `تجهیزات ${tag}`, 50, "بمباس", 1, 630_000, null, 0, "نامحدود", 1, null, ""],
        [454, `نیدل ${tag}`, "", 11, `تجهیزات ${tag}`, null, "", 0, 230_000, 280_000, 0, "ناموجود", 0, null, ""],
      ],
    },
    { name: "محصولات تنوع دار", rows: [VARS, [455, 1, "x", "51", 0, 630_000, 700_000, 0], [455, 2, "x", "58", 1, 650_000, null, 0]] },
  ]);
}

test("merchant imports a Mixin product export: preview, import with categories / variants / before-discount, re-import updates; accessible", async ({ page }) => {
  await apiSignUp(page);
  const s = await createLiveStore(page);
  const tag = rand();
  await page.goto(`/dashboard/stores/${s.storeId}/products`);
  await page.getByRole("link", { name: "ورود از اکسل" }).click();
  await expect(page).toHaveURL(new RegExp(`/dashboard/stores/${s.storeId}/products/import$`));
  await waitForHydration(page, "[data-testid=product-import] button");

  await page.locator("#product-import-file").setInputFiles({ name: "products.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: mixinFile(tag, 2_780_000) });
  const preview = page.getByTestId("import-preview");
  await expect(preview).toContainText("۳ محصول آماده‌ی ورود");
  await expect(preview).toContainText("۱ محصول با ۲ تنوع");
  await expect(preview).toContainText("نامحدود");
  await expect(page.getByRole("table", { name: "پیش‌نمایش محصولات" })).toContainText(`تراول ماگ ${tag}`);
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).include("[data-testid=product-import]").analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes[0]?.html.slice(0, 100)}`)).toEqual([]);

  await page.getByRole("button", { name: "ورود ۳ محصول" }).click();
  const result = page.getByTestId("import-result");
  await expect(result).toContainText("ورود تمام شد");
  await expect(result).toContainText("۳ محصول ساخته شد");

  const mug = await db.product.findFirstOrThrow({ where: { storeId: s.storeId, name: `تراول ماگ ${tag}` }, include: { category: true } });
  expect(mug).toMatchObject({ status: "ACTIVE", price: 2_780_000, compareAtPrice: 3_000_000, stockQuantity: 4, weightGrams: 450, description: "ماگ دوجداره" });
  expect(mug.category?.name).toBe(`شات و ماگ ${tag}`);
  const tamper = await db.product.findFirstOrThrow({ where: { storeId: s.storeId, name: `تمپر ${tag}` }, include: { variants: { orderBy: { position: "asc" } } } });
  expect(tamper.variants.map((v) => [v.options, v.price, v.compareAtPrice, v.stockQuantity])).toEqual([
    [[{ name: "سایز", value: "51" }], 630_000, 700_000, 1000],
    [[{ name: "سایز", value: "58" }], 650_000, null, 1000],
  ]);
  expect((await db.product.findFirstOrThrow({ where: { storeId: s.storeId, name: `نیدل ${tag}` } })).status).toBe("DRAFT");

  // the same file again, with a new price: nothing is duplicated, the price is updated
  await page.getByRole("button", { name: "ورود فایل دیگر" }).click();
  await page.locator("#product-import-file").setInputFiles({ name: "products.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: mixinFile(tag, 2_500_000) });
  await page.getByRole("button", { name: "ورود ۳ محصول" }).click();
  await expect(result).toContainText("۳ محصول به‌روز شد");
  expect((await db.product.findFirstOrThrow({ where: { id: mug.id } })).price).toBe(2_500_000);
  expect(await db.product.count({ where: { storeId: s.storeId, name: { endsWith: tag } } })).toBe(3);
});

test("a file that is not a Mixin export is refused with a clear message, before anything is sent", async ({ page }) => {
  await apiSignUp(page);
  const s = await createLiveStore(page);
  await page.goto(`/dashboard/stores/${s.storeId}/products/import`);
  await waitForHydration(page, "[data-testid=product-import] button");
  await page.locator("#product-import-file").setInputFiles({ name: "x.xlsx", mimeType: "application/octet-stream", buffer: Buffer.from("name,price\nچای,1000") });
  await expect(page.getByTestId("product-import").getByRole("alert")).toContainText("xlsx");
  await page.locator("#product-import-file").setInputFiles({ name: "y.xlsx", mimeType: "application/octet-stream", buffer: makeXlsx([{ name: "Sheet1", rows: [["title", "cost"], ["x", 1]] }]) });
  await expect(page.getByTestId("product-import").getByRole("alert")).toContainText("میکسین");
});
