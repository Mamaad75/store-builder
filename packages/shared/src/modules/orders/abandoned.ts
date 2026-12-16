/**
 * Abandoned carts and the "needs attention" counts of the store menu. Pure: shared by the API (rules) and the dashboard (labels).
 *
 * A cart is ABANDONED when it still has products and nobody touched it for an hour: placing an order empties the cart in the same
 * transaction, so a cart with products is never an order. Only the last week is shown (older carts are mostly gone for good, and carts
 * are deleted after 30 days untouched anyway).
 */

/** Minutes without activity before a cart with products counts as abandoned. */
export const ABANDONED_AFTER_MINUTES = 60;
/** Only carts last touched within this many days are listed and counted. */
export const ABANDONED_WINDOW_DAYS = 7;
/** At most this many carts are listed (the most recent first). */
export const ABANDONED_LIST_LIMIT = 100;

/** The last time anything happened in a cart: the cart itself or any of its lines. */
export function lastActivity(cartUpdatedAt: Date, lineUpdatedAts: readonly Date[]): Date {
  return lineUpdatedAts.reduce((m, d) => (d > m ? d : m), cartUpdatedAt);
}

/** The window [from, to] a cart's last activity must fall in to be abandoned at `now`. */
export function abandonedWindow(now: Date): { from: Date; to: Date } {
  return { from: new Date(now.getTime() - ABANDONED_WINDOW_DAYS * 86_400_000), to: new Date(now.getTime() - ABANDONED_AFTER_MINUTES * 60_000) };
}

export function isAbandoned(last: Date, itemCount: number, now: Date): boolean {
  if (itemCount <= 0) return false;
  const w = abandonedWindow(now);
  return last >= w.from && last <= w.to;
}

export interface AbandonedCartLine {
  productId: string;
  name: string;
  /** "رنگ: قرمز، سایز: L" for a variant; null for a plain product. */
  variant: string | null;
  quantity: number;
  /** The current unit price (carts store no price). */
  unitPrice: number;
  imageKey: string | null;
  /** False when the product is no longer on sale (draft/archived). */
  available: boolean;
}

export interface AbandonedCart {
  id: string;
  /** Signed-in shopper; null for a guest (a guest's cart carries no contact details). */
  customer: { id: string; name: string | null; phone: string } | null;
  lines: AbandonedCartLine[];
  itemCount: number;
  subtotal: number;
  lastActivityAt: string;
  createdAt: string;
}

export interface AbandonedCartList {
  windowDays: number;
  afterMinutes: number;
  total: number;
  /** Of `total`, carts of signed-in shoppers (they can be contacted). */
  withContact: number;
  totalValue: number;
  carts: AbandonedCart[];
}

/** The counts behind the menu badges, refreshed by the dashboard every minute. */
export interface StoreAttention {
  /** New orders waiting for the merchant to confirm them (PLACED). */
  newOrders: number;
  /** Card-to-card orders with a receipt waiting for review. */
  receiptsToReview: number;
  abandonedCarts: number;
}

/** "رنگ: قرمز، سایز: L" from a variant's stored options ([{name, value}]); anything unexpected is skipped. */
export function variantLabel(options: unknown): string | null {
  if (!Array.isArray(options)) return null;
  const parts = options
    .filter((o): o is { name: string; value: string } => !!o && typeof o === "object" && typeof (o as { name?: unknown }).name === "string" && typeof (o as { value?: unknown }).value === "string")
    .map((o) => `${o.name}: ${o.value}`);
  return parts.length ? parts.join("، ") : null;
}

/** The badge text: up to 99, then "۹۹+". */
export function badgeText(n: number): string {
  return n > 99 ? "۹۹+" : n.toLocaleString("fa-IR");
}
