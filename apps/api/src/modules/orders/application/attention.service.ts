import {
  ABANDONED_AFTER_MINUTES,
  ABANDONED_LIST_LIMIT,
  ABANDONED_WINDOW_DAYS,
  abandonedWindow,
  isAbandoned,
  lastActivity,
  variantLabel,
  type AbandonedCart,
  type AbandonedCartList,
  type StoreAttention,
} from "@store-builder/shared/modules/orders/abandoned";

/** A cart with products, as read for the abandoned-cart list (no shopper token, nothing that would let anyone open the cart). */
export interface CartRow {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  customer: { id: string; name: string | null; phone: string } | null;
  items: {
    updatedAt: Date;
    quantity: number;
    product: { id: string; name: string; price: number; status: string; imageKey: string | null };
    variant: { price: number; options: unknown } | null;
  }[];
}

/** What the attention counts and the abandoned-cart list read, always scoped to ONE store (the caller's, from the access guard). */
export interface AttentionReader {
  newOrders(storeId: string): Promise<number>;
  receiptsToReview(storeId: string): Promise<number>;
  /** Carts with at least one line, touched (the cart or a line) at or after `since`; the most recent first, at most `scan`. */
  cartsTouchedSince(storeId: string, since: Date, scan: number): Promise<CartRow[]>;
}

/** How many recently touched carts are read to find the abandoned ones (a store rarely has this many in a week). */
export const CART_SCAN = 1_000;

export class AttentionService {
  constructor(
    private readonly reader: AttentionReader,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  /** The menu badges: new orders to confirm, receipts to review, abandoned carts of the last week. */
  async attention(a: { storeId: string }): Promise<StoreAttention> {
    const [newOrders, receiptsToReview, carts] = await Promise.all([this.reader.newOrders(a.storeId), this.reader.receiptsToReview(a.storeId), this.abandoned(a.storeId)]);
    return { newOrders, receiptsToReview, abandonedCarts: carts.length };
  }

  async abandonedCarts(a: { storeId: string }): Promise<AbandonedCartList> {
    const carts = await this.abandoned(a.storeId);
    return {
      windowDays: ABANDONED_WINDOW_DAYS,
      afterMinutes: ABANDONED_AFTER_MINUTES,
      total: carts.length,
      withContact: carts.filter((c) => c.customer).length,
      totalValue: carts.reduce((s, c) => s + c.subtotal, 0),
      carts: carts.slice(0, ABANDONED_LIST_LIMIT),
    };
  }

  private async abandoned(storeId: string): Promise<AbandonedCart[]> {
    const now = this.clock();
    const rows = await this.reader.cartsTouchedSince(storeId, abandonedWindow(now).from, CART_SCAN);
    const out: AbandonedCart[] = [];
    for (const r of rows) {
      const last = lastActivity(r.updatedAt, r.items.map((i) => i.updatedAt));
      const itemCount = r.items.reduce((n, i) => n + i.quantity, 0);
      if (!isAbandoned(last, itemCount, now)) continue;
      const lines = r.items.map((i) => ({
        productId: i.product.id,
        name: i.product.name,
        variant: i.variant ? variantLabel(i.variant.options) : null,
        quantity: i.quantity,
        unitPrice: i.variant?.price ?? i.product.price,
        imageKey: i.product.imageKey,
        available: i.product.status === "ACTIVE",
      }));
      out.push({
        id: r.id,
        customer: r.customer,
        lines,
        itemCount,
        subtotal: lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0),
        lastActivityAt: last.toISOString(),
        createdAt: r.createdAt.toISOString(),
      });
    }
    return out.sort((x, y) => y.lastActivityAt.localeCompare(x.lastActivityAt));
  }
}
