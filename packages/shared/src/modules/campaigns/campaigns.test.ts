import { describe, expect, it } from "vitest";
import type { StorefrontData } from "../../templates/storefront-data.js";
import { campaignInputSchema, campaignState, chances, dealPrice, headlineDeal, pickSegment, prizeCode, runningDeals, wheelInputSchema, wheelOpen, withDeals, type CampaignDeals } from "./campaigns.js";
import { evaluateDiscount, type DiscountRule } from "../discounts/discounts.js";

const now = new Date("2026-12-20T12:00:00Z");
const h = (n: number) => new Date(now.getTime() + n * 3600_000).toISOString();

describe("flash deal prices", () => {
  it("takes the percent off, rounding down to whole thousands from 10,000 toman", () => {
    expect(dealPrice(450_000, 20)).toBe(360_000);
    expect(dealPrice(459_900, 15)).toBe(390_000); // 390,915 -> 390,000: never more than the stated percent
    expect(dealPrice(9_900, 10)).toBe(8_910);
    expect(dealPrice(1, 90)).toBe(1);
  });

  it("a campaign runs between its start and end when switched on; the best deal of a product wins, ties end first", () => {
    const c = (over: Partial<CampaignDeals>): CampaignDeals => ({ title: "یلدا", occasion: "YALDA", startsAt: h(-1), endsAt: h(5), active: true, items: [{ productId: "p1", percent: 20 }], ...over });
    expect(campaignState(c({}), now)).toBe("running");
    expect(campaignState(c({ startsAt: h(1) }), now)).toBe("scheduled");
    expect(campaignState(c({ endsAt: h(0) }), now)).toBe("ended"); // the end is exclusive
    expect(campaignState(c({ active: false }), now)).toBe("off");
    const deals = runningDeals(
      [c({ title: "الف", items: [{ productId: "p1", percent: 20 }, { productId: "p2", percent: 10 }] }), c({ title: "ب", endsAt: h(2), items: [{ productId: "p1", percent: 20 }] }), c({ title: "ج", startsAt: h(1), items: [{ productId: "p2", percent: 50 }] })],
      now,
    );
    expect(deals.get("p1")).toMatchObject({ title: "ب", percent: 20, endsAt: h(2) });
    expect(deals.get("p2")).toMatchObject({ title: "الف", percent: 10 });
  });

  it("the overlay discounts products and variants, keeps the higher struck price, and touches nothing else", () => {
    const data = {
      products: [
        { id: "p1", price: 500_000, variants: [] },
        { id: "p2", price: 100_000, compareAtPrice: 200_000, variants: [] },
        { id: "p3", price: 300_000, variants: [{ id: "v1", price: 300_000 }, { id: "v2", price: 400_000, compareAtPrice: 450_000 }] },
        { id: "p4", price: 50_000, variants: [] },
      ],
    } as unknown as StorefrontData;
    const out = withDeals(data, runningDeals([{ title: "یلدا", occasion: "YALDA", startsAt: h(-1), endsAt: h(3), active: true, items: [{ productId: "p1", percent: 20 }, { productId: "p2", percent: 10 }, { productId: "p3", percent: 50 }] }], now));
    const [p1, p2, p3, p4] = out.products as unknown as { price: number; variants: unknown[]; deal?: unknown }[];
    expect(p1).toMatchObject({ price: 400_000, compareAtPrice: 500_000, deal: { percent: 20, title: "یلدا", occasion: "YALDA", endsAt: h(3) } });
    expect(p2).toMatchObject({ price: 90_000, compareAtPrice: 200_000 });
    expect(p3!.price).toBe(150_000);
    expect(p3!.variants).toEqual([{ id: "v1", price: 150_000, compareAtPrice: 300_000 }, { id: "v2", price: 200_000, compareAtPrice: 450_000 }]);
    expect(p4).toBe(data.products[3]);
    expect(data.products[0]).toEqual({ id: "p1", price: 500_000, variants: [] }); // the cached snapshot is never changed
    expect(withDeals(data, new Map())).toBe(data);
    expect(headlineDeal(out)).toEqual({ title: "یلدا", occasion: "YALDA", endsAt: h(3), count: 3, maxPercent: 50 });
    expect(headlineDeal(data)).toBeNull();
  });

  it("validates a campaign: dates in order, at most 60 days, each product once, 1..90 percent", () => {
    const base = { title: "یلدا", occasion: "YALDA", startsAt: h(0), endsAt: h(24), items: [{ productId: "p1", percent: "۲۰" }] };
    expect(campaignInputSchema.parse(base)).toMatchObject({ active: true, items: [{ productId: "p1", percent: 20 }] });
    expect(campaignInputSchema.safeParse({ ...base, endsAt: h(0) }).success).toBe(false);
    expect(campaignInputSchema.safeParse({ ...base, endsAt: h(24 * 61) }).success).toBe(false);
    expect(campaignInputSchema.safeParse({ ...base, items: [{ productId: "p1", percent: 91 }] }).success).toBe(false);
    expect(campaignInputSchema.safeParse({ ...base, items: [{ productId: "p1", percent: 5 }, { productId: "p1", percent: 6 }] }).success).toBe(false);
    expect(campaignInputSchema.safeParse({ ...base, items: [] }).success).toBe(false);
  });
});

describe("wheel", () => {
  const segs = [
    { label: "۱۰٪", prize: "PERCENT", value: 10, weight: 50 },
    { label: "پوچ", prize: "NONE", weight: 30 },
    { label: "ارسال رایگان", prize: "FREE_SHIPPING", value: 99, weight: 20 },
  ];
  it("validates and normalises; at least one slice must have a chance", () => {
    const w = wheelInputSchema.parse({ title: "گردونهٔ یلدا", segments: segs });
    expect(w).toMatchObject({ occasion: "GENERAL", active: true, codeValidDays: 3, minOrder: null, maxDiscount: null });
    expect(w.segments[2]!.value).toBe(0);
    expect(wheelInputSchema.safeParse({ title: "x x", segments: segs.slice(0, 2) }).success).toBe(false);
    expect(wheelInputSchema.safeParse({ title: "x x", segments: segs.map((s) => ({ ...s, weight: 0 })) }).success).toBe(false);
    expect(wheelInputSchema.safeParse({ title: "x x", segments: [{ ...segs[0], value: 95 }, segs[1], segs[2]] }).success).toBe(false);
  });

  it("picks the slice by weight, and shows chances", () => {
    const w = [{ weight: 50 }, { weight: 0 }, { weight: 30 }, { weight: 20 }];
    expect([0, 49, 50, 79, 80, 99].map((r) => pickSegment(w, r))).toEqual([0, 0, 2, 2, 3, 3]); // a zero-weight slice never lands
    expect(chances(w)).toEqual([50, 0, 30, 20]);
  });

  it("is open between its optional dates when switched on", () => {
    expect(wheelOpen({ active: true, startsAt: null, endsAt: null }, now)).toBe(true);
    expect(wheelOpen({ active: false, startsAt: null, endsAt: null }, now)).toBe(false);
    expect(wheelOpen({ active: true, startsAt: h(1), endsAt: null }, now)).toBe(false);
    expect(wheelOpen({ active: true, startsAt: null, endsAt: h(0) }, now)).toBe(false);
  });

  it("prize codes look like discount codes and only their winner can use them", () => {
    let i = 0;
    const code = prizeCode(() => i++ % 3);
    expect(code).toBe("WINABCABCA");
    expect(code).toMatch(/^[A-Z0-9][A-Z0-9_-]{2,31}$/);
    const rule: DiscountRule = { id: "d", code, type: "PERCENT", value: 10, maxDiscount: null, minOrder: null, startsAt: null, endsAt: null, usageLimit: 1, perCustomerLimit: 1, firstOrderOnly: false, scope: "ALL", scopeIds: [], active: true, onlyCustomerId: "c1" };
    const cart = { lines: [{ productId: "p", categoryId: null, lineTotal: 100_000 }], subtotal: 100_000, shippingCost: 0 };
    const usage = { total: 0, byCustomer: 0, hasPriorOrders: false };
    expect(evaluateDiscount(rule, cart, { ...usage, customerId: "c1" }, now)).toMatchObject({ ok: true, amount: 10_000 });
    expect(evaluateDiscount(rule, cart, { ...usage, customerId: "c2" }, now)).toEqual({ ok: false, reason: "not_yours" });
    expect(evaluateDiscount(rule, cart, { ...usage, customerId: null }, now)).toEqual({ ok: false, reason: "not_yours" });
    expect(evaluateDiscount({ ...rule, onlyCustomerId: null }, cart, usage, now)).toMatchObject({ ok: true }); // ordinary codes unchanged
  });
});
