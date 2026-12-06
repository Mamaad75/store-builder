import { describe, expect, it } from "vitest";
import { NotFoundError, ValidationError } from "@store-builder/shared/modules/stores/errors";
import { makeStorefront, PRODUCT_A } from "@store-builder/shared/testing/storefront-fixtures";
import { ChannelsService } from "./channels.service.js";
import type { ChannelRepository } from "./ports.js";

function setup(origin: string | null = "https://koorowshcoffee.ir") {
  const rows = new Map<string, Date>();
  const repo: ChannelRepository = {
    connected: async () => [...rows].map(([channel, connectedAt]) => ({ channel, connectedAt })),
    connect: async (_s, c) => void (rows.has(c) || rows.set(c, new Date("2026-12-06T10:00:00Z"))),
    disconnect: async (_s, c) => void rows.delete(c),
  };
  const svc = new ChannelsService(repo, { publishedData: async () => makeStorefront({ products: [PRODUCT_A] }), canonicalOrigin: async () => origin });
  return { svc, rows };
}

describe("ChannelsService", () => {
  it("lists every channel of the catalog; only Torob can be connected now; nothing is connected by default", async () => {
    const { channels } = await setup().svc.list({ storeId: "s1" });
    expect(channels.map((c) => [c.key, c.available, c.connected])).toEqual([["torob", true, false], ["emalls", false, false], ["digikala", false, false], ["basalam", false, false]]);
    expect(channels[0]!.torob).toMatchObject({ apiUrl: "https://koorowshcoffee.ir/torob_api/v3/products", readiness: { published: true, items: 1, withoutImage: [PRODUCT_A.name] } });
  });
  it("connect and disconnect Torob (idempotent); a coming channel or an unknown key is not found; no subdomain yet is refused", async () => {
    const t = setup();
    expect((await t.svc.connect({ storeId: "s1" }, "torob")).channels[0]).toMatchObject({ connected: true, connectedAt: "2026-12-06T10:00:00.000Z" });
    await t.svc.connect({ storeId: "s1" }, "torob");
    expect(t.rows.size).toBe(1);
    expect((await t.svc.disconnect({ storeId: "s1" }, "torob")).channels[0]!.connected).toBe(false);
    await expect(t.svc.connect({ storeId: "s1" }, "digikala")).rejects.toBeInstanceOf(NotFoundError);
    await expect(t.svc.connect({ storeId: "s1" }, "x")).rejects.toBeInstanceOf(NotFoundError);
    await expect(setup(null).svc.connect({ storeId: "s1" }, "torob")).rejects.toBeInstanceOf(ValidationError);
  });
});
