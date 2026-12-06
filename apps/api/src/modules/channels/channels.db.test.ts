import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { NotFoundError, ValidationError } from "@store-builder/shared/modules/stores/errors";
import { createStoreHosts } from "../domains/domains.api.js";
import { publishStore } from "../publishing/service.js";
import { prisma, resetDb } from "../../test/db-helpers.js";
import { draftRevisionOf, publishableStore } from "../../test/publish-helpers.js";
import { twoTenants } from "../../test/catalog-helpers.js";
import { connectedChannels } from "./channels.api.js";
import { createChannelsService } from "./infrastructure/compose.js";

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

const service = () => createChannelsService(createStoreHosts({ rootDomain: "localhost:3000", protocol: "http" }));

describe("sales channels (real PostgreSQL)", () => {
  it("Torob is off until connected; connect / disconnect are idempotent and per store; the card shows the API address and readiness", async () => {
    const t = await publishableStore({ products: 2 });
    await publishStore(t.owner.id, t.storeId, { expectedDraftRevision: await draftRevisionOf(t.storeId) });
    const other = await publishableStore({ products: 1 });

    const before = await service().list({ storeId: t.storeId });
    expect(before.channels.map((c) => [c.key, c.available, c.connected])).toEqual([
      ["torob", true, false],
      ["emalls", false, false],
      ["digikala", false, false],
      ["basalam", false, false],
    ]);
    expect(await connectedChannels(t.storeId)).toEqual([]);

    const after = await service().connect({ storeId: t.storeId }, "torob");
    await service().connect({ storeId: t.storeId }, "torob"); // twice: still one row
    const torob = after.channels[0]!;
    expect(torob).toMatchObject({ connected: true, torob: { apiUrl: `http://${t.label}.localhost:3000/torob_api/v3/products`, readiness: { published: true, products: 2, items: 2 } } });
    expect(torob.connectedAt).toMatch(/^\d{4}-/);
    expect(await connectedChannels(t.storeId)).toEqual(["torob"]);
    expect(await connectedChannels(other.storeId)).toEqual([]); // the other store is untouched

    await service().disconnect({ storeId: t.storeId }, "torob");
    await service().disconnect({ storeId: t.storeId }, "torob");
    expect(await connectedChannels(t.storeId)).toEqual([]);
  });

  it("an unknown or coming-soon channel is not found; a store without a subdomain cannot connect yet", async () => {
    const t = await publishableStore({ products: 1 });
    await expect(service().connect({ storeId: t.storeId }, "digikala")).rejects.toBeInstanceOf(NotFoundError);
    await expect(service().connect({ storeId: t.storeId }, "nope")).rejects.toBeInstanceOf(NotFoundError);
    const { a1 } = await twoTenants(); // no subdomain
    await expect(service().connect({ storeId: a1 }, "torob")).rejects.toBeInstanceOf(ValidationError);
    expect(await prisma.storeChannel.count()).toBe(0);
  });

  it("only channels that can be connected are stored (database CHECK), and the rows go with the store", async () => {
    const t = await publishableStore({ products: 1 });
    await expect(prisma.storeChannel.create({ data: { storeId: t.storeId, channel: "other" } })).rejects.toThrow();
    await service().connect({ storeId: t.storeId }, "torob");
    await prisma.store.delete({ where: { id: t.storeId } });
    expect(await prisma.storeChannel.count()).toBe(0);
  });
});
