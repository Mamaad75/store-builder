import type { StorefrontData } from "@store-builder/shared/templates/storefront-data";
import type { SignatureCheck } from "../domain/token.js";

/** What the Torob feed reads, injected (the application layer does no I/O of its own). */
export interface TorobSources {
  /** The hosts the store answers on (the token's `aud` must be one of them) and its canonical origin (the products' URLs). */
  hostsOf(label: string): Promise<{ audiences: string[]; canonicalOrigin: string }>;
  /** The store's published storefront with live prices applied; null when the store is not live (unpublished, suspended, unknown). */
  publishedData(label: string): Promise<{ storeId: string; data: StorefrontData } | null>;
  /** When each product was created and last changed; deleted products are absent. */
  productTimes(storeId: string, productIds: string[]): Promise<Map<string, { createdAt: Date; updatedAt: Date }>>;
  /** The public URL of a stored image key, or null. */
  mediaUrl(key: string): string | null;
  signatureValid: SignatureCheck;
  nowSeconds(): number;
  /** Operational log of refused tokens (no token content). */
  refused?(label: string, problem: string): void;
}
