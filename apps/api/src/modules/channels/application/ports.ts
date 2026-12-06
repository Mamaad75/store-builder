import type { StorefrontData } from "@store-builder/shared/templates/storefront-data";

/** The store's connected channels (a row = connected). Bound to the store the access guard resolved. */
export interface ChannelRepository {
  connected(storeId: string): Promise<{ channel: string; connectedAt: Date }[]>;
  /** Idempotent; audited by the caller's route. */
  connect(storeId: string, channel: string): Promise<void>;
  disconnect(storeId: string, channel: string): Promise<void>;
}

/** What the channel cards show about the store. */
export interface StoreFacts {
  /** The PUBLISHED storefront (what channels receive), or null when the store is not live. */
  publishedData(storeId: string): Promise<StorefrontData | null>;
  /** The store's canonical origin (verified custom domain, else subdomain); null before a subdomain is chosen. */
  canonicalOrigin(storeId: string): Promise<string | null>;
}
