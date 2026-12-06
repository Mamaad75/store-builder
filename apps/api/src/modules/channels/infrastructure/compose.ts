import type { StoreHosts } from "../../domains/domains.api.js";
import { loadPublishedSnapshot } from "../../publishing/publishing.api.js";
import { ChannelsService } from "../application/channels.service.js";
import { PrismaChannelRepository, storeFacts } from "./prisma-channels.repository.js";

export function createChannelsService(hosts: StoreHosts): ChannelsService {
  return new ChannelsService(new PrismaChannelRepository(), {
    async publishedData(storeId) {
      const { versionId } = await storeFacts(storeId);
      return versionId ? loadPublishedSnapshot(versionId) : null;
    },
    async canonicalOrigin(storeId) {
      const { label } = await storeFacts(storeId);
      return label ? hosts.canonicalOrigin(label) : null;
    },
  });
}
