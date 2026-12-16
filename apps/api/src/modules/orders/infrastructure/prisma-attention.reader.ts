import { db } from "../../../lib/db.js";
import type { AttentionReader, CartRow } from "../application/attention.service.js";
import { RECEIPT_REVIEW_WHERE } from "./receipt-review.js";

/** Read-only counts and carts for the menu badges and the abandoned-cart list. Every query is filtered by the caller's storeId. */
export class PrismaAttentionReader implements AttentionReader {
  newOrders(storeId: string) {
    return db.order.count({ where: { storeId, status: "PLACED" } });
  }

  receiptsToReview(storeId: string) {
    return db.order.count({ where: { storeId, ...RECEIPT_REVIEW_WHERE } });
  }

  async cartsTouchedSince(storeId: string, since: Date, scan: number): Promise<CartRow[]> {
    const rows = await db.cart.findMany({
      where: { storeId, items: { some: {} }, OR: [{ updatedAt: { gte: since } }, { items: { some: { updatedAt: { gte: since } } } }] },
      select: {
        id: true,
        createdAt: true,
        updatedAt: true,
        customer: { select: { id: true, name: true, phone: true } },
        items: {
          select: {
            updatedAt: true,
            quantity: true,
            product: { select: { id: true, name: true, price: true, status: true, image: { select: { key: true } } } },
            variant: { select: { price: true, options: true } },
          },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: { updatedAt: "desc" },
      take: scan,
    });
    return rows.map((r) => ({
      ...r,
      items: r.items.map((i) => ({ ...i, product: { id: i.product.id, name: i.product.name, price: i.product.price, status: i.product.status, imageKey: i.product.image?.key ?? null } })),
    }));
  }
}
