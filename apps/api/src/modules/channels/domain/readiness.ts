import { TOROB_MIN_IMAGE_PX } from "@store-builder/shared/modules/channels/channels";
import type { StorefrontData } from "@store-builder/shared/templates/storefront-data";

/**
 * Is the store ready for Torob, from its PUBLISHED storefront (what Torob receives): how many items Torob gets (one per variant) and
 * which products Torob will not show (no image, or a main image under 600 px on a side). Pure.
 */
export interface TorobReadiness {
  published: boolean;
  /** Items Torob receives: one per product without variants, one per variant. */
  items: number;
  products: number;
  withoutImage: string[];
  smallImage: string[];
}

export function torobReadiness(data: StorefrontData | null): TorobReadiness {
  if (!data) return { published: false, items: 0, products: 0, withoutImage: [], smallImage: [] };
  const withoutImage: string[] = [];
  const smallImage: string[] = [];
  let items = 0;
  for (const p of data.products) {
    items += p.variants.length || 1;
    if (!p.image) withoutImage.push(p.name);
    else if (p.image.width < TOROB_MIN_IMAGE_PX || p.image.height < TOROB_MIN_IMAGE_PX) smallImage.push(p.name);
  }
  return { published: true, items, products: data.products.length, withoutImage, smallImage };
}
