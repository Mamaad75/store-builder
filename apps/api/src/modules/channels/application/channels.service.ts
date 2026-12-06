import { CHANNEL_CATALOG, isChannelKey } from "@store-builder/shared/modules/channels/channels";
import { NotFoundError, ValidationError } from "@store-builder/shared/modules/stores/errors";
import { torobReadiness, type TorobReadiness } from "../domain/readiness.js";
import type { ChannelRepository, StoreFacts } from "./ports.js";

/** The store the request resolved to (the access guard's context). */
export type Scope = { storeId: string };

export interface ChannelCard {
  key: string;
  name: string;
  description: string;
  available: boolean;
  connected: boolean;
  connectedAt: string | null;
  /** Torob only: where Torob reads the products, and what it will (not) show. */
  torob: { apiUrl: string | null; readiness: TorobReadiness } | null;
}

/**
 * The store's sales channels (permission store.settings to change, store.view to see): every channel of the catalog with whether the
 * store is connected. Connecting is the merchant's explicit act: nothing is sent to a channel before it, nothing after disconnecting.
 */
export class ChannelsService {
  constructor(
    private readonly repo: ChannelRepository,
    private readonly facts: StoreFacts,
  ) {}

  async list({ storeId }: Scope): Promise<{ channels: ChannelCard[] }> {
    const [rows, data, origin] = await Promise.all([this.repo.connected(storeId), this.facts.publishedData(storeId), this.facts.canonicalOrigin(storeId)]);
    const on = new Map(rows.map((r) => [r.channel, r.connectedAt]));
    return {
      channels: CHANNEL_CATALOG.map((c) => ({
        key: c.key,
        name: c.name,
        description: c.description,
        available: c.available,
        connected: on.has(c.key),
        connectedAt: on.get(c.key)?.toISOString() ?? null,
        torob: c.key === "torob" ? { apiUrl: origin ? `${origin}/torob_api/v3/products` : null, readiness: torobReadiness(data) } : null,
      })),
    };
  }

  async connect({ storeId }: Scope, key: unknown): Promise<{ channels: ChannelCard[] }> {
    if (!isChannelKey(key)) throw new NotFoundError();
    if (!(await this.facts.canonicalOrigin(storeId))) throw new ValidationError({ channel: ["اول از «انتشار» یک زیردامنه برای فروشگاه انتخاب کنید و فروشگاه را منتشر کنید."] });
    await this.repo.connect(storeId, key);
    return this.list({ storeId });
  }

  async disconnect({ storeId }: Scope, key: unknown): Promise<{ channels: ChannelCard[] }> {
    if (!isChannelKey(key)) throw new NotFoundError();
    await this.repo.disconnect(storeId, key);
    return this.list({ storeId });
  }
}
