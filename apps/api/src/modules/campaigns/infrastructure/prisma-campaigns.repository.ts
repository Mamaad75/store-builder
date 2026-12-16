import { randomInt } from "node:crypto";
import type { Prisma } from "@prisma/client";
import type { CampaignInput, Occasion, SpinResult, WheelInput, WheelPrize, WheelSegment } from "@store-builder/shared/modules/campaigns/campaigns";
import { pickSegment, prizeCode, prizeText } from "@store-builder/shared/modules/campaigns/campaigns";
import { db } from "../../../lib/db.js";
import { codeTakenInTx, createPrizeCodeInTx } from "../../discounts/discounts.api.js";
import type { CampaignRow, CampaignsStore, SpinRow, WheelRow } from "../application/ports.js";

// Campaigns: the only file of the module that reaches the database. Every query is filtered by the caller's storeId.

const TX = { timeout: 10_000, maxWait: 5_000 } as const;
const prismaCode = (e: unknown) => (typeof e === "object" && e !== null ? (e as { code?: unknown }).code : undefined);

const campaignSelect = {
  id: true, title: true, occasion: true, startsAt: true, endsAt: true, active: true, createdAt: true,
  items: { select: { productId: true, percent: true, product: { select: { name: true, price: true, status: true } } }, orderBy: { id: "asc" } },
} satisfies Prisma.CampaignSelect;
type CRow = Prisma.CampaignGetPayload<{ select: typeof campaignSelect }>;
const toCampaign = (r: CRow): CampaignRow => ({
  id: r.id, title: r.title, occasion: r.occasion as Occasion, startsAt: r.startsAt.toISOString(), endsAt: r.endsAt.toISOString(), active: r.active, createdAt: r.createdAt.toISOString(),
  items: r.items.map((i) => ({ productId: i.productId, percent: i.percent, name: i.product.name, price: i.product.price, onSale: i.product.status === "ACTIVE" })),
});

const wheelSelect = {
  id: true, title: true, occasion: true, active: true, startsAt: true, endsAt: true, segments: true, codeValidDays: true, minOrder: true, maxDiscount: true, round: true, updatedAt: true,
} satisfies Prisma.SpinWheelSelect;
type WRow = Prisma.SpinWheelGetPayload<{ select: typeof wheelSelect }>;
const toWheel = (r: WRow): WheelRow => ({
  id: r.id, title: r.title, occasion: r.occasion as Occasion, active: r.active, startsAt: r.startsAt?.toISOString() ?? null, endsAt: r.endsAt?.toISOString() ?? null,
  segments: r.segments as unknown as WheelSegment[], codeValidDays: r.codeValidDays, minOrder: r.minOrder === null ? null : Number(r.minOrder),
  maxDiscount: r.maxDiscount === null ? null : Number(r.maxDiscount), round: r.round, updatedAt: r.updatedAt.toISOString(),
});

const toSpin = (s: { segment: number; label: string; prize: string; value: number; code: string | null; expiresAt: Date | null }): SpinResult => ({
  segment: s.segment, label: s.label, prize: s.prize as WheelPrize, value: s.value, code: s.code, expiresAt: s.expiresAt?.toISOString() ?? null,
});

export class PrismaCampaignsStore implements CampaignsStore {
  async list(storeId: string) {
    return (await db.campaign.findMany({ where: { storeId }, select: campaignSelect, orderBy: [{ startsAt: "desc" }, { id: "asc" }] })).map(toCampaign);
  }

  /** The ids among `ids` that are products of this store (anything else is refused, never attached). */
  async ownProducts(storeId: string, ids: string[]) {
    const rows = await db.product.findMany({ where: { storeId, id: { in: ids } }, select: { id: true } });
    return new Set(rows.map((r) => r.id));
  }

  async create(storeId: string, d: CampaignInput, max: number) {
    const r = await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"campaigns:" + storeId}))`;
      if ((await tx.campaign.count({ where: { storeId } })) >= max) return "limit" as const;
      const c = await tx.campaign.create({
        data: { storeId, title: d.title, occasion: d.occasion, startsAt: new Date(d.startsAt), endsAt: new Date(d.endsAt), active: d.active },
        select: { id: true },
      });
      await tx.campaignItem.createMany({ data: d.items.map((i) => ({ storeId, campaignId: c.id, productId: i.productId, percent: i.percent })) });
      return tx.campaign.findFirstOrThrow({ where: { storeId, id: c.id }, select: campaignSelect });
    }, TX);
    return r === "limit" ? r : toCampaign(r);
  }

  async update(storeId: string, id: string, d: CampaignInput) {
    const r = await db.$transaction(async (tx) => {
      const n = await tx.campaign.updateMany({ where: { storeId, id }, data: { title: d.title, occasion: d.occasion, startsAt: new Date(d.startsAt), endsAt: new Date(d.endsAt), active: d.active } });
      if (!n.count) return null;
      await tx.campaignItem.deleteMany({ where: { storeId, campaignId: id } });
      await tx.campaignItem.createMany({ data: d.items.map((i) => ({ storeId, campaignId: id, productId: i.productId, percent: i.percent })) });
      return tx.campaign.findFirstOrThrow({ where: { storeId, id }, select: campaignSelect });
    }, TX);
    return r ? toCampaign(r) : null;
  }

  async remove(storeId: string, id: string) {
    return (await db.campaign.deleteMany({ where: { storeId, id } })).count > 0;
  }

  async wheel(storeId: string) {
    const r = await db.spinWheel.findUnique({ where: { storeId }, select: wheelSelect });
    return r ? toWheel(r) : null;
  }

  async saveWheel(storeId: string, d: WheelInput) {
    const data = {
      title: d.title, occasion: d.occasion, active: d.active, startsAt: d.startsAt ? new Date(d.startsAt) : null, endsAt: d.endsAt ? new Date(d.endsAt) : null,
      segments: d.segments as unknown as Prisma.InputJsonValue, codeValidDays: d.codeValidDays, minOrder: d.minOrder === null ? null : BigInt(d.minOrder),
      maxDiscount: d.maxDiscount === null ? null : BigInt(d.maxDiscount),
    };
    return toWheel(await db.spinWheel.upsert({ where: { storeId }, create: { storeId, ...data }, update: data, select: wheelSelect }));
  }

  async newRound(storeId: string) {
    const n = await db.spinWheel.updateMany({ where: { storeId }, data: { round: { increment: 1 } } });
    return n.count > 0 ? this.wheel(storeId) : null;
  }

  async removeWheel(storeId: string) {
    return (await db.spinWheel.deleteMany({ where: { storeId } })).count > 0;
  }

  async spins(storeId: string, wheelId: string, limit: number): Promise<{ total: number; won: number; used: number; recent: SpinRow[] }> {
    const [total, won, rows] = await Promise.all([
      db.wheelSpin.count({ where: { storeId, wheelId } }),
      db.wheelSpin.count({ where: { storeId, wheelId, code: { not: null } } }),
      db.wheelSpin.findMany({
        where: { storeId, wheelId },
        select: { round: true, label: true, prize: true, value: true, code: true, expiresAt: true, createdAt: true, customer: { select: { name: true, phone: true } } },
        orderBy: { createdAt: "desc" },
        take: limit,
      }),
    ]);
    // a won code is "used" while a redemption of it stands (its order is not cancelled or expired)
    const codes = rows.map((r) => r.code).filter((c): c is string => !!c);
    const usedCodes = new Set(
      (await db.discount.findMany({ where: { storeId, source: "WHEEL", code: { in: codes }, redemptions: { some: { released: false } } }, select: { code: true } })).map((d) => d.code),
    );
    const used = await db.discount.count({ where: { storeId, source: "WHEEL", redemptions: { some: { released: false } } } });
    return {
      total, won, used,
      recent: rows.map((r) => ({ round: r.round, label: r.label, prize: r.prize as WheelPrize, value: r.value, code: r.code, expiresAt: r.expiresAt?.toISOString() ?? null, createdAt: r.createdAt.toISOString(), customer: r.customer, used: !!r.code && usedCodes.has(r.code) })),
    };
  }

  async mySpin(storeId: string, wheelId: string, round: number, customerId: string) {
    const s = await db.wheelSpin.findUnique({ where: { wheelId_round_customerId: { wheelId, round, customerId } }, select: { storeId: true, segment: true, label: true, prize: true, value: true, code: true, expiresAt: true } });
    return s && s.storeId === storeId ? toSpin(s) : null;
  }

  /**
   * One spin, in ONE transaction: the slice is drawn here (crypto randomness, the merchant's weights), the prize code (if any) is created
   * bound to the customer, and the spin row is written; the UNIQUE (wheel, round, customer) makes a second spin of the round fail
   * ("already"), even when two arrive at once.
   */
  async spin(storeId: string, w: WheelRow, customerId: string, now: Date): Promise<SpinResult | "already"> {
    const total = w.segments.reduce((s, x) => s + x.weight, 0);
    const index = pickSegment(w.segments, randomInt(total));
    const seg = w.segments[index]!;
    try {
      return await db.$transaction(async (tx) => {
        let code: string | null = null;
        let expiresAt: Date | null = null;
        if (seg.prize !== "NONE") {
          for (let i = 0; i < 5 && !code; i++) {
            const c = prizeCode(randomInt);
            if (!(await codeTakenInTx({ tx }, storeId, c))) code = c;
          }
          if (!code) throw new Error("prize code space exhausted"); // ~10^10 codes: never in practice
          expiresAt = new Date(now.getTime() + w.codeValidDays * 86_400_000);
          await createPrizeCodeInTx({ tx }, {
            storeId, customerId, code, title: `${w.title}: ${prizeText(seg.prize, seg.value)}`, type: seg.prize, value: seg.value,
            maxDiscount: w.maxDiscount, minOrder: w.minOrder, endsAt: expiresAt,
          });
        }
        const s = await tx.wheelSpin.create({
          data: { storeId, wheelId: w.id, round: w.round, customerId, segment: index, label: seg.label, prize: seg.prize, value: seg.value, code, expiresAt },
          select: { segment: true, label: true, prize: true, value: true, code: true, expiresAt: true },
        });
        return toSpin(s);
      }, TX);
    } catch (e) {
      if (prismaCode(e) === "P2002") return "already";
      throw e;
    }
  }
}
