/** Public API of the channels module (docs/architecture/modules.md). */
export { ChannelsService } from "./application/channels.service.js";
/** Torob's feed and the public store read: which channels a store is connected to (keys). */
export { connectedChannels } from "./infrastructure/prisma-channels.repository.js";
