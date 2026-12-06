import { log } from "../../../lib/log.js";
import { mediaPublicUrl } from "../../../lib/storage/index.js";
import type { StoreHosts } from "../../domains/domains.api.js";
import { connectedChannels } from "../../channels/channels.api.js";
import { livePricesOf, loadPublishedSnapshot, resolveLiveStore, withLivePrices } from "../../publishing/publishing.api.js";
import { TorobFeedService } from "../application/torob.service.js";
import { ed25519Check } from "./ed25519.js";
import { productTimes } from "./prisma-torob.repository.js";

/** The feed with its real sources. `publicKeyPem`: tests only (Torob's real key otherwise). */
export function createTorobFeedService(hosts: StoreHosts, publicKeyPem?: string): TorobFeedService {
  return new TorobFeedService({
    async hostsOf(label) {
      const origins = await hosts.originsOf(label);
      return { audiences: origins.map((o) => o.replace(/^https?:\/\//, "").toLowerCase()), canonicalOrigin: await hosts.canonicalOrigin(label) };
    },
    async publishedData(label) {
      const live = await resolveLiveStore(label);
      // Only a store whose merchant connected Torob («کانال‌های فروش»): otherwise Torob gets an empty list, as for a store not live.
      if (!live || !(await connectedChannels(live.storeId)).includes("torob")) return null;
      const data = await loadPublishedSnapshot(live.versionId);
      return live && data ? { storeId: live.storeId, data: withLivePrices(data, await livePricesOf(live.storeId)) } : null;
    },
    productTimes,
    mediaUrl(key) {
      try {
        return mediaPublicUrl(key);
      } catch {
        return null; // storage not configured (development): no image links
      }
    },
    signatureValid: ed25519Check(publicKeyPem),
    nowSeconds: () => Math.floor(Date.now() / 1000),
    refused: (label, problem) => log.info("torob.token_refused", { label, problem }),
  });
}
