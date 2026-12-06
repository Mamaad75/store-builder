/**
 * Sales channels (decided 2026-12-06): marketplaces and shopping search engines a store can send its products to. Nothing is sent until
 * the merchant connects a channel on «کانال‌های فروش»; disconnecting stops it. Torob is the first; the others are listed as coming.
 */
export const CHANNEL_KEYS = ["torob"] as const;
export type ChannelKey = (typeof CHANNEL_KEYS)[number];

export interface ChannelInfo {
  key: string;
  name: string;
  description: string;
  /** false = shown as «به‌زودی», cannot be connected yet. */
  available: boolean;
}

export const CHANNEL_CATALOG: readonly ChannelInfo[] = [
  { key: "torob", name: "ترب", description: "موتور جست‌وجو و مقایسه‌ی قیمت. محصولات منتشرشده‌ی فروشگاه با قیمت و موجودی به‌روز در ترب نمایش داده می‌شوند.", available: true },
  { key: "emalls", name: "ایمالز", description: "موتور جست‌وجو و مقایسه‌ی قیمت.", available: false },
  { key: "digikala", name: "دیجی‌کالا", description: "فروش محصولات در بازار دیجی‌کالا.", available: false },
  { key: "basalam", name: "باسلام", description: "فروش محصولات در بازار باسلام.", available: false },
];

export const isChannelKey = (k: unknown): k is ChannelKey => typeof k === "string" && (CHANNEL_KEYS as readonly string[]).includes(k);

/** Torob does not show a product without an image, or whose main image is under this many pixels on either side. */
export const TOROB_MIN_IMAGE_PX = 600;
