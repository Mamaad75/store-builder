import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { ImportItemInput } from "@store-builder/shared/modules/products/import";
import { ValidationError } from "@store-builder/shared/modules/stores/errors";
import { prisma, resetDb } from "../../test/db-helpers.js";
import { twoTenants, validProduct } from "../../test/catalog-helpers.js";
import { importProducts } from "./import.js";
import { createProduct, getProduct } from "./service.js";

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

const item = (o: Partial<ImportItemInput> = {}): ImportItemInput => ({
  row: 2,
  name: "تمپر قهوه اسپیرال",
  category: "تجهیزات",
  price: 630_000,
  compareAtPrice: 700_000,
  stockQuantity: 4,
  active: true,
  weightGrams: 450,
  description: "تمپر آلومینیومی",
  brand: "بمباس",
  variants: [],
  ...o,
});
const coffee = item({
  row: 3,
  name: "قهوه روبوستا",
  category: "قهوه",
  price: 679_000,
  compareAtPrice: null,
  brand: null,
  variants: [
    { options: [{ name: "نوع", value: "دون قهوه" }, { name: "مقدار", value: "250 گرم" }], price: 679_000, compareAtPrice: 720_000, stockQuantity: 1000 },
    { options: [{ name: "نوع", value: "دون قهوه" }, { name: "مقدار", value: "500 گرم" }], price: 1_344_000, compareAtPrice: null, stockQuantity: 1000 },
  ],
});

describe("product import (one batch)", () => {
  it("creates products with category (made by name once), brand spec, price before discount, variants, and activates them", async () => {
    const { a, a1 } = await twoTenants();
    const { outcomes } = await importProducts({ storeId: a1, ownerId: a.id }, { items: [item(), coffee, item({ row: 4, name: "نیدل قهوه", active: false, compareAtPrice: null })] });
    expect(outcomes.map((o) => o.result)).toEqual(["created", "created", "created"]);

    const tamper = await getProduct(a.id, a1, (outcomes[0] as { productId: string }).productId);
    expect(tamper).toMatchObject({ status: "ACTIVE", price: 630_000, compareAtPrice: 700_000, stockQuantity: 4, weightGrams: 450, description: "تمپر آلومینیومی", category: { name: "تجهیزات" } });
    expect(tamper.specs).toEqual([{ label: "برند", value: "بمباس" }]);
    const beans = await prisma.product.findUniqueOrThrow({ where: { id: (outcomes[1] as { productId: string }).productId }, include: { variants: { orderBy: { position: "asc" } } } });
    expect(beans).toMatchObject({ status: "ACTIVE", price: 679_000, stockQuantity: 2000 });
    expect(beans.variants.map((v) => [v.price, v.compareAtPrice])).toEqual([[679_000, 720_000], [1_344_000, null]]);
    expect((await prisma.product.findFirstOrThrow({ where: { name: "نیدل قهوه" } })).status).toBe("DRAFT"); // inactive in the source
    expect(await prisma.productCategory.count({ where: { storeId: a1 } })).toBe(2); // تجهیزات once, قهوه once
  });

  it("importing again UPDATES the product of the same name (price, before-discount, stock, variants) and leaves the rest alone", async () => {
    const { a, a1 } = await twoTenants();
    const first = await importProducts({ storeId: a1, ownerId: a.id }, { items: [item(), coffee] });
    const tamperId = (first.outcomes[0] as { productId: string }).productId;
    await prisma.product.update({ where: { id: tamperId }, data: { description: "متن خود فروشنده" } });

    const again = await importProducts({ storeId: a1, ownerId: a.id }, {
      items: [
        item({ price: 650_000, compareAtPrice: null, stockQuantity: 9, description: "متن فایل" }),
        { ...coffee, variants: [{ ...coffee.variants[0]!, price: 690_000, stockQuantity: 3 }] },
      ],
    });
    expect(again.outcomes.map((o) => o.result)).toEqual(["updated", "updated"]);
    expect(await getProduct(a.id, a1, tamperId)).toMatchObject({ price: 650_000, compareAtPrice: null, stockQuantity: 9, description: "متن خود فروشنده" });
    const beans = await prisma.product.findFirstOrThrow({ where: { name: "قهوه روبوستا" }, include: { variants: true } });
    expect(beans.variants.map((v) => [v.price, v.stockQuantity])).toEqual([[690_000, 3]]);
    expect(await prisma.product.count({ where: { storeId: a1 } })).toBe(2); // nothing duplicated
  });

  it("a bad row fails alone with its row number; two products of that name are not guessed; another store is untouched", async () => {
    const { a, b, a1, b1 } = await twoTenants();
    await createProduct(a.id, a1, validProduct({ name: "دوقلو" }));
    await createProduct(a.id, a1, validProduct({ name: "دوقلو" }));
    const { outcomes } = await importProducts({ storeId: a1, ownerId: a.id }, {
      items: [item({ row: 7, price: -5 }), item({ row: 8, name: "دوقلو" }), { row: 9, name: "x", nope: true }, item({ row: 10, name: "سالم" })],
    });
    expect(outcomes.map((o) => [o.row, o.result])).toEqual([[7, "failed"], [8, "failed"], [9, "failed"], [10, "created"]]);
    expect(outcomes[1]).toMatchObject({ error: expect.stringContaining("چند محصول") });
    expect(await prisma.product.count({ where: { storeId: b1 } })).toBe(0);
    // the other owner cannot import into this store (owner-scoped services: not found)
    const foreign = await importProducts({ storeId: a1, ownerId: b.id }, { items: [item({ name: "نفوذ" })] });
    expect(foreign.outcomes[0]).toMatchObject({ result: "failed" });
    expect(await prisma.product.count({ where: { name: "نفوذ" } })).toBe(0);
  });

  it("the plan's product limit stops creating (flagged `limit`, with the plan sentence); updates still pass", async () => {
    const { a, a1 } = await twoTenants();
    await prisma.storeSubscription.deleteMany({ where: { storeId: a1 } }); // no subscription: the free limit applies
    const many = Array.from({ length: 20 }, (_, i) => item({ row: i + 2, name: `کالا ${i}`, category: null, brand: null }));
    await importProducts({ storeId: a1, ownerId: a.id }, { items: many });
    const second = await importProducts({ storeId: a1, ownerId: a.id }, { items: Array.from({ length: 12 }, (_, i) => item({ row: i + 30, name: `دیگر ${i}`, category: null, brand: null })) });
    // the free limit is 30 products (no subscription): ten more are created, then every create fails with the plan's sentence
    expect(second.outcomes.filter((o) => o.result === "created")).toHaveLength(10);
    expect(second.outcomes.at(-1)).toMatchObject({ result: "failed", limit: true, error: expect.stringContaining("اشتراک") });
    const update = await importProducts({ storeId: a1, ownerId: a.id }, { items: [item({ row: 2, name: "کالا 0", price: 1, compareAtPrice: null, category: null, brand: null })] });
    expect(update.outcomes[0]).toMatchObject({ result: "updated" });
  });

  it("a batch is 1 to 20 rows", async () => {
    const { a, a1 } = await twoTenants();
    await expect(importProducts({ storeId: a1, ownerId: a.id }, { items: [] })).rejects.toBeInstanceOf(ValidationError);
    await expect(importProducts({ storeId: a1, ownerId: a.id }, { items: Array.from({ length: 21 }, (_, i) => item({ row: i + 2, name: `p${i}` })) })).rejects.toBeInstanceOf(ValidationError);
  });
});
