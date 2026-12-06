import { db } from "../../../lib/db.js";
import type { ChannelRepository } from "../application/ports.js";

export class PrismaChannelRepository implements ChannelRepository {
  async connected(storeId: string) {
    return db.storeChannel.findMany({ where: { storeId }, select: { channel: true, connectedAt: true }, orderBy: { connectedAt: "asc" } });
  }
  async connect(storeId: string, channel: string) {
    await db.storeChannel.upsert({ where: { storeId_channel: { storeId, channel } }, create: { storeId, channel }, update: {} });
  }
  async disconnect(storeId: string, channel: string) {
    await db.storeChannel.deleteMany({ where: { storeId, channel } });
  }
}

/** For other modules (Torob's feed, the public store read): the channels a store is connected to, by key. */
export async function connectedChannels(storeId: string): Promise<string[]> {
  return (await db.storeChannel.findMany({ where: { storeId }, select: { channel: true } })).map((r) => r.channel);
}

/** The store's published snapshot version and its subdomain label (null when not published / no subdomain). */
export async function storeFacts(storeId: string): Promise<{ versionId: string | null; label: string | null }> {
  const s = await db.store.findUnique({ where: { id: storeId }, select: { status: true, publishedVersionId: true, domains: { where: { kind: "SUBDOMAIN" }, select: { host: true }, take: 1 } } });
  return { versionId: s?.status === "PUBLISHED" ? s.publishedVersionId : null, label: s?.domains[0]?.host ?? null };
}
