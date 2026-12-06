import { db } from "../../../lib/db.js";

/**
 * When each of the store's products was created and last changed (Torob's date_added / date_updated). Read-only, ids and two timestamps
 * only; a product deleted since its store was published is simply absent (the feed then leaves it out).
 */
export async function productTimes(storeId: string, productIds: string[]): Promise<Map<string, { createdAt: Date; updatedAt: Date }>> {
  if (productIds.length === 0) return new Map();
  const rows = await db.$queryRaw<{ id: string; createdAt: Date; updatedAt: Date }[]>`
    SELECT "id", "createdAt", "updatedAt" FROM "Product" WHERE "storeId" = ${storeId} AND "id" = ANY(${productIds}::text[])`;
  return new Map(rows.map((r) => [r.id, { createdAt: r.createdAt, updatedAt: r.updatedAt }]));
}
