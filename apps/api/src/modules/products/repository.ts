import type { Prisma } from "@prisma/client";
import { db } from "../../lib/db.js";
import { escapeLike } from "@store-builder/shared/lib/text";
import type { MutationContext } from "../stores/mutation.js";
import type { ProductStatus } from "@store-builder/shared/modules/products/status";

export const productSelect = {
  id: true,
  name: true,
  slug: true,
  description: true,
  price: true,
  compareAtPrice: true,
  stockQuantity: true,
  weightGrams: true,
  specs: true, // raw stored JSON: analysed (never rewritten) by lib/product-specs
  status: true,
  categoryId: true,
  category: { select: { id: true, name: true } },
  image: { select: { id: true, key: true, width: true, height: true } },
  createdAt: true,
  updatedAt: true,
  // How many variants and price links the product has: the list disables the quick edit of a price or stock that something else owns.
  _count: { select: { variants: true, priceLinks: true } },
  // The extra gallery images after `image`, in order.
  gallery: { select: { media: { select: { id: true, key: true, width: true, height: true } } }, orderBy: { position: "asc" } },
} satisfies Prisma.ProductSelect;

export type ProductView = Prisma.ProductGetPayload<{ select: typeof productSelect }>;

export interface ProductFilters {
  q?: string; // already normalised with normalizeSearchQuery
  categoryId?: string | "none";
  status?: ProductStatus;
  page: number;
  pageSize: number;
}

export class ProductRepository {
  constructor(private readonly ownerId: string) {
    if (!ownerId) throw new Error("ProductRepository requires an ownerId");
  }

  private where(storeId: string, f: Pick<ProductFilters, "q" | "categoryId" | "status">): Prisma.ProductWhereInput {
    const and: Prisma.ProductWhereInput[] = [];
    if (f.q) {
      // Prisma's `contains` does NOT escape LIKE wildcards, so escape them here. searchKey and slug are
      // already normalised/lowercase, and q went through the same normalisation.
      const like = escapeLike(f.q);
      and.push({ OR: [{ searchKey: { contains: like } }, { slug: { contains: like.replace(/\s+/g, "-") } }] });
    }
    if (f.categoryId === "none") and.push({ categoryId: null });
    else if (f.categoryId) and.push({ categoryId: f.categoryId });
    if (f.status) and.push({ status: f.status });
    return { storeId, store: { ownerId: this.ownerId }, AND: and };
  }

  /** Ids of the store's products with exactly this name (at most `take`): the spreadsheet import updates a product of the same name. */
  async idsByName(storeId: string, name: string, take: number): Promise<string[]> {
    const rows = await db.product.findMany({ where: { storeId, store: { ownerId: this.ownerId }, name }, select: { id: true }, orderBy: { createdAt: "asc" }, take });
    return rows.map((r) => r.id);
  }

  async list(storeId: string, f: ProductFilters) {
    const where = this.where(storeId, f);
    const total = await db.product.count({ where });
    const totalPages = Math.max(1, Math.ceil(total / f.pageSize));
    const page = Math.min(f.page, totalPages);
    const items = await db.product.findMany({
      where,
      select: productSelect,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * f.pageSize,
      take: f.pageSize,
    });
    return { items, total, page, pageSize: f.pageSize, totalPages };
  }

  /**
   * Keyset page (v1, phase 2.5): rows strictly after `after` in the list order (createdAt desc, id desc). Stable under inserts and
   * deletes, unlike offsets. One extra row is read to know whether a next page exists.
   */
  async listAfter(storeId: string, f: Pick<ProductFilters, "q" | "categoryId" | "status">, after: { createdAt: Date; id: string } | null, limit: number) {
    const where = this.where(storeId, f);
    const total = await db.product.count({ where });
    const keyset: Prisma.ProductWhereInput = after ? { OR: [{ createdAt: { lt: after.createdAt } }, { createdAt: after.createdAt, id: { lt: after.id } }] } : {};
    const rows = await db.product.findMany({ where: { AND: [where, keyset] }, select: productSelect, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: limit + 1 });
    const items = rows.slice(0, limit);
    const last = items.at(-1);
    return { items, total, last: rows.length > limit && last ? { createdAt: last.createdAt, id: last.id } : null };
  }

  find(storeId: string, id: string): Promise<ProductView | null> {
    return db.product.findFirst({
      where: { id, storeId, store: { ownerId: this.ownerId } },
      select: productSelect,
    });
  }
}

// ---- writes: require a MutationContext ----

const scope = (ctx: MutationContext, id?: string) => ({
  ...(id ? { id } : {}),
  storeId: ctx.storeId,
  store: { ownerId: ctx.ownerId },
});

export const countInTx = (ctx: MutationContext) => ctx.tx.product.count({ where: scope(ctx) });

export const findInTx = (ctx: MutationContext, id: string) =>
  ctx.tx.product.findFirst({ where: scope(ctx, id), select: productSelect });

/** Current slugs AND every slug ever published in this store (reserved forever): a generated slug avoids both. */
export async function slugsStartingWith(ctx: MutationContext, base: string): Promise<Set<string>> {
  const rows = await ctx.tx.product.findMany({
    where: { ...scope(ctx), slug: { startsWith: base } },
    select: { slug: true },
  });
  const reserved = await ctx.tx.publishedSlug.findMany({ where: { storeId: ctx.storeId, slug: { startsWith: base } }, select: { slug: true } });
  return new Set([...rows.map((r) => r.slug), ...reserved.map((r) => r.slug)]);
}

/** Published-slug rows relevant to assigning `slug` to `productId` (null = a product that does not exist yet). */
export async function publishedSlugFacts(ctx: MutationContext, productId: string | null, slug: string) {
  const rows = await ctx.tx.publishedSlug.findMany({
    where: { storeId: ctx.storeId, OR: [{ slug }, ...(productId ? [{ productId }] : [])] },
    select: { productId: true, slug: true },
  });
  return {
    reservedForAnotherProduct: rows.some((r) => r.slug === slug && r.productId !== productId),
    ownPublished: rows.filter((r) => r.productId === productId).map((r) => r.slug),
  };
}

export interface NewProductRow {
  name: string;
  slug: string;
  description: string;
  price: number;
  compareAtPrice: number | null;
  stockQuantity: number;
  weightGrams: number | null;
  categoryId: string | null;
  searchKey: string;
  specs: Prisma.InputJsonValue;
}

export async function insertProduct(ctx: MutationContext, data: NewProductRow) {
  return ctx.tx.product.create({
    data: { ...data, storeId: ctx.storeId, status: "DRAFT" },
    select: productSelect,
  });
}

export type ProductPatchRow = Partial<Omit<NewProductRow, never>>;

export async function updateProductRow(ctx: MutationContext, id: string, data: ProductPatchRow): Promise<boolean> {
  const res = await ctx.tx.product.updateMany({ where: scope(ctx, id), data });
  return res.count === 1;
}

/** Conditional on the status that was read, as a second line of defence behind the store lock. */
export async function setStatusRow(
  ctx: MutationContext,
  id: string,
  from: ProductStatus,
  to: ProductStatus,
): Promise<boolean> {
  const res = await ctx.tx.product.updateMany({ where: { ...scope(ctx, id), status: from }, data: { status: to } });
  return res.count === 1;
}

export async function deleteProductRow(ctx: MutationContext, id: string): Promise<boolean> {
  const res = await ctx.tx.product.deleteMany({ where: scope(ctx, id) });
  return res.count === 1;
}

// ---- product image reference (written only here, through a MutationContext) ----

export const findProductImageInTx = (ctx: MutationContext, id: string) =>
  ctx.tx.product.findFirst({ where: scope(ctx, id), select: { id: true, imageId: true } });

/** The gallery rows of a product (images 2 to 6), in position order. */
export const galleryRows = (ctx: MutationContext, productId: string) =>
  ctx.tx.productImage.findMany({ where: { storeId: ctx.storeId, productId }, select: { id: true, mediaId: true, position: true }, orderBy: { position: "asc" } });

export async function addGalleryRow(ctx: MutationContext, productId: string, mediaId: string, position: number): Promise<void> {
  await ctx.tx.productImage.create({ data: { storeId: ctx.storeId, productId, mediaId, position } });
}

export async function deleteGalleryRow(ctx: MutationContext, productId: string, mediaId: string): Promise<boolean> {
  return (await ctx.tx.productImage.deleteMany({ where: { storeId: ctx.storeId, productId, mediaId } })).count === 1;
}

/** Points a gallery row at another media (the primary image and a gallery image swap places). */
export async function retargetGalleryRow(ctx: MutationContext, productId: string, fromMediaId: string, toMediaId: string): Promise<void> {
  await ctx.tx.productImage.updateMany({ where: { storeId: ctx.storeId, productId, mediaId: fromMediaId }, data: { mediaId: toMediaId } });
}

export async function setProductImageRow(ctx: MutationContext, id: string, imageId: string | null): Promise<boolean> {
  const res = await ctx.tx.product.updateMany({ where: scope(ctx, id), data: { imageId } });
  return res.count === 1;
}
