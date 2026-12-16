import { describe, expect, it } from "vitest";
import { CampaignLimitError, WheelAlreadySpunError, WheelClosedError, WheelRateLimitedError } from "@store-builder/shared/modules/campaigns/errors";
import { NotFoundError, ValidationError } from "@store-builder/shared/modules/stores/errors";
import { CampaignsService } from "./campaigns.service.js";
import type { CampaignsStore, WheelRow } from "./ports.js";

const NOW = new Date("2026-12-20T12:00:00Z");
const h = (n: number) => new Date(NOW.getTime() + n * 3600_000).toISOString();
const wheel: WheelRow = {
  id: "w1", title: "گردونهٔ یلدا", occasion: "YALDA", active: true, startsAt: null, endsAt: null, codeValidDays: 3, minOrder: null, maxDiscount: null, round: 2, updatedAt: h(0),
  segments: [{ label: "۱۰٪", prize: "PERCENT", value: 10, weight: 50 }, { label: "پوچ", prize: "NONE", value: 0, weight: 50 }, { label: "ارسال", prize: "FREE_SHIPPING", value: 0, weight: 0 }],
};
const win = { segment: 0, label: "۱۰٪", prize: "PERCENT" as const, value: 10, code: "WINABCDEFG", expiresAt: h(72) };

function setup(over: Partial<CampaignsStore> = {}, allowed = true) {
  const calls: unknown[][] = [];
  const cleared: string[] = [];
  const repo = {
    list: async () => [{ id: "c1", title: "یلدا", occasion: "YALDA", startsAt: h(-1), endsAt: h(5), active: true, createdAt: h(-2), items: [] }],
    ownProducts: async (_s: string, ids: string[]) => new Set(ids.filter((i) => i !== "foreign")),
    create: async (...a: unknown[]) => (calls.push(["create", ...a]), { id: "c2", title: "t", occasion: "GENERAL", startsAt: h(1), endsAt: h(5), active: true, createdAt: h(0), items: [] }),
    update: async () => null,
    remove: async () => true,
    wheel: async () => wheel,
    saveWheel: async () => wheel,
    newRound: async () => wheel,
    removeWheel: async () => true,
    spins: async () => ({ total: 0, won: 0, used: 0, recent: [] }),
    mySpin: async () => null,
    spin: async (...a: unknown[]) => (calls.push(["spin", a[0], (a[1] as WheelRow).round, a[2]]), win),
    ...over,
  } as CampaignsStore;
  const limiter = { consume: async (k: string) => (calls.push(["limit", k]), { allowed, retryAfterSeconds: 120 }) };
  return { svc: new CampaignsService(repo, limiter, (s) => cleared.push(s), () => NOW), calls, cleared };
}

describe("CampaignsService: flash deals", () => {
  const body = { title: "یلدا", occasion: "YALDA", startsAt: h(1), endsAt: h(5), items: [{ productId: "p1", percent: 20 }] };

  it("lists with the state at now; creates after validation and the ownership check, then clears the price cache", async () => {
    const { svc, calls, cleared } = setup();
    expect((await svc.list({ storeId: "s1" }))[0]!.state).toBe("running");
    await expect(svc.create({ storeId: "s1" }, { ...body, items: [{ productId: "p1", percent: 95 }] })).rejects.toBeInstanceOf(ValidationError);
    await expect(svc.create({ storeId: "s1" }, { ...body, items: [{ productId: "foreign", percent: 10 }] })).rejects.toMatchObject({ fieldErrors: { items: [expect.any(String)] } });
    expect(calls).toEqual([]);
    expect((await svc.create({ storeId: "s1" }, body)).state).toBe("scheduled");
    expect(calls[0]![0]).toBe("create");
    expect(cleared).toEqual(["s1"]);
  });

  it("limit, missing campaign, bad id", async () => {
    await expect(setup({ create: async () => "limit" }).svc.create({ storeId: "s1" }, body)).rejects.toBeInstanceOf(CampaignLimitError);
    await expect(setup().svc.update({ storeId: "s1" }, "c9", body)).rejects.toBeInstanceOf(NotFoundError);
    await expect(setup().svc.remove({ storeId: "s1" }, "../x")).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("CampaignsService: wheel", () => {
  it("the shopper's view hides the chances; their own result of THIS round is included", async () => {
    const { svc } = setup({ mySpin: async (_s, _w, round, c) => (round === 2 && c === "c1" ? win : null) });
    const v = await svc.publicWheel("s1", "c1");
    expect(v).toMatchObject({ title: "گردونهٔ یلدا", signedIn: true, mine: win, codeValidDays: 3 });
    expect(JSON.stringify(v!.segments)).not.toMatch(/weight/);
    expect(await svc.publicWheel("s1", null)).toMatchObject({ signedIn: false, mine: null });
    expect(await setup({ wheel: async () => ({ ...wheel, active: false }) }).svc.publicWheel("s1", null)).toBeNull();
  });

  it("spin: closed, already spun, rate limited, else the repository spins the current round", async () => {
    await expect(setup({ wheel: async () => ({ ...wheel, endsAt: h(-1) }) }).svc.spin("s1", "c1", "ip")).rejects.toBeInstanceOf(WheelClosedError);
    await expect(setup({ mySpin: async () => win }).svc.spin("s1", "c1", "ip")).rejects.toBeInstanceOf(WheelAlreadySpunError);
    await expect(setup({}, false).svc.spin("s1", "c1", "ip")).rejects.toBeInstanceOf(WheelRateLimitedError);
    await expect(setup({ spin: async () => "already" }).svc.spin("s1", "c1", "ip")).rejects.toBeInstanceOf(WheelAlreadySpunError);
    const { svc, calls } = setup();
    expect(await svc.spin("s1", "c1", "ip")).toEqual(win);
    expect(calls).toEqual([["limit", "wheel:s1:ip"], ["spin", "s1", 2, "c1"]]);
  });
});
