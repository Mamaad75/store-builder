import type { Prisma } from "@prisma/client";
import { GATEWAYS, GATEWAY_AUTO_REFUNDS, type Gateway } from "@store-builder/shared/modules/orders/orders";
import { db } from "../../../lib/db.js";
import { recordEvent } from "../../../platform/outbox/outbox.js";
import { restockReservationInTx } from "../../inventory/inventory.api.js";
import { releaseDiscountInTx } from "../../discounts/discounts.api.js";
import type { ClaimResult, OrderForPayment, PaymentAttempt, PaymentOrderDetails, PaymentStore } from "../application/ports.js";

// Phase 3.5 (D35-1): the Payment table. Lock order everywhere: the Order row first, then its Payment rows (as orders do with stock rows).

const TX = { timeout: 10_000, maxWait: 5_000 } as const;
/** Review D35c-1: only attempts of gateways that refund unverified payments by themselves may be closed without being verified. */
const AUTO_REFUND = GATEWAYS.filter((g) => GATEWAY_AUTO_REFUNDS[g]);
type Tx = Prisma.TransactionClient;

const attemptSelect = {
  id: true, storeId: true, orderId: true, provider: true, sandbox: true, authority: true, amountRial: true, status: true, createdAt: true, claimedAt: true,
  verifySentAt: true, merchantFingerprint: true, returnKeyHash: true, checks: true,
} satisfies Prisma.PaymentSelect;
const toAttempt = (r: Prisma.PaymentGetPayload<{ select: typeof attemptSelect }>): PaymentAttempt => ({ ...r, provider: r.provider as Gateway, amountRial: Number(r.amountRial) });

async function lockOrder(tx: Tx, storeId: string, orderId: string) {
  const [row] = await tx.$queryRaw<{ status: string; method: string; paymentDeadline: Date | null; number: number }[]>`
    SELECT status::text AS status, "paymentMethod"::text AS method, "paymentDeadline", number FROM "Order" WHERE id = ${orderId} AND "storeId" = ${storeId} FOR UPDATE`;
  return row ?? null;
}

type LockedAttempt = { id: string; status: string; claimedAt: Date | null; verifySentAt: Date | null };
async function lockAttempts(tx: Tx, storeId: string, orderId: string) {
  return tx.$queryRaw<LockedAttempt[]>`
    SELECT id, status::text AS status, "claimedAt", "verifySentAt" FROM "Payment" WHERE "storeId" = ${storeId} AND "orderId" = ${orderId} ORDER BY "createdAt" FOR UPDATE`;
}

/** An attempt that may hold captured money: being verified, or a verify was sent and its answer was lost. Blocks cancel and expiry. */
export const holdsMoney = (a: { status: string; verifySentAt: Date | null }) =>
  a.status === "VERIFYING" || a.status === "PAID" || (a.status === "CREATED" && a.verifySentAt !== null);

function startable(o: { status: string; method: string; paymentDeadline: Date | null } | null, attempts: LockedAttempt[], now: Date, max: number) {
  // Review D35b-1: only an ONLINE order is paid through a gateway (a card-to-card order is paid by transfer and the merchant's approval).
  if (!o || o.method !== "ONLINE" || o.status !== "AWAITING_PAYMENT" || !o.paymentDeadline || o.paymentDeadline <= now) return "closed" as const;
  if (attempts.some(holdsMoney)) return "busy" as const;
  return attempts.length >= max ? ("too_many" as const) : ("ok" as const);
}

export class PrismaPaymentStore implements PaymentStore {
  async orderForPayment(storeId: string, orderId: string): Promise<OrderForPayment | null> {
    const o = await db.order.findFirst({
      where: { storeId, id: orderId },
      select: { number: true, status: true, paymentMethod: true, total: true, phone: true, paymentGateway: true, paymentDeadline: true, customerId: true, linkedByPhone: true, store: { select: { name: true } } },
    });
    return o
      ? { number: o.number, gateway: (o.paymentGateway as Gateway | null) ?? (o.paymentMethod === "ONLINE" ? "ZARINPAL" : null), status: o.status, total: Number(o.total), phone: o.phone, deadline: o.paymentDeadline, storeName: o.store.name, customerId: o.customerId, linkedByPhone: o.linkedByPhone }
      : null;
  }

  async canStart(storeId: string, orderId: string, now: Date, maxAttempts: number) {
    return db.$transaction(async (tx) => {
      const o = await lockOrder(tx, storeId, orderId);
      return startable(o, await lockAttempts(tx, storeId, orderId), now, maxAttempts);
    }, TX);
  }

  async record(
    a: { id: string; storeId: string; orderId: string; provider: Gateway; sandbox: boolean; authority: string; amountRial: number; merchantFingerprint: string; returnKeyHash: string },
    now: Date,
    maxAttempts: number,
  ) {
    return db.$transaction(async (tx) => {
      const o = await lockOrder(tx, a.storeId, a.orderId);
      const r = startable(o, await lockAttempts(tx, a.storeId, a.orderId), now, maxAttempts);
      if (r === "ok") await tx.payment.create({ data: { ...a, amountRial: BigInt(a.amountRial) } });
      return r;
    }, TX);
  }

  async byAuthority(storeId: string, authority: string) {
    const r = await db.payment.findFirst({ where: { storeId, authority }, select: attemptSelect });
    return r ? toAttempt(r) : null;
  }

  async byId(storeId: string, id: string) {
    const r = await db.payment.findFirst({ where: { storeId, id }, select: attemptSelect });
    return r ? toAttempt(r) : null;
  }

  async paidAttempt(storeId: string, orderId: string) {
    const r = await db.payment.findFirst({ where: { storeId, orderId, status: "PAID" }, select: attemptSelect });
    return r ? toAttempt(r) : null;
  }

  async markCancelled(attemptId: string, status: "REFUNDED" | "REFUND_REQUIRED") {
    await db.payment.updateMany({ where: { id: attemptId, status: "PAID" }, data: { status } });
  }

  async torobPayMarkup(storeId: string) {
    return (await db.storePaymentSetting.findUnique({ where: { storeId }, select: { torobpayMarkupPermille: true } }))?.torobpayMarkupPermille ?? 0;
  }

  async setTorobPayMarkup(storeId: string, permille: number) {
    await db.storePaymentSetting.upsert({ where: { storeId }, create: { storeId, torobpayMarkupPermille: permille }, update: { torobpayMarkupPermille: permille } });
  }

  async orderDetails(storeId: string, orderId: string): Promise<PaymentOrderDetails | null> {
    const o = await db.order.findFirst({
      where: { storeId, id: orderId },
      select: {
        recipientName: true, phone: true, province: true, city: true, addressLine: true, postalCode: true, shippingCost: true, discountAmount: true, installmentFee: true,
        items: { orderBy: { position: "asc" }, select: { id: true, productId: true, name: true, variantLabel: true, unitPrice: true, quantity: true, lineTotal: true } },
      },
    });
    if (!o) return null;
    // The product's category now (a snapshot is not kept); a product without one (or deleted since) is "other".
    const products = await db.product.findMany({
      where: { storeId, id: { in: [...new Set(o.items.map((i) => i.productId))] } },
      select: { id: true, category: { select: { name: true } } },
    });
    const cat = new Map(products.map((p) => [p.id, p.category?.name ?? null]));
    return {
      items: o.items.map((i) => ({
        id: i.id,
        name: i.variantLabel ? `${i.name} - ${i.variantLabel}` : i.name,
        quantity: i.quantity,
        unitRial: i.unitPrice * 10,
        lineRial: Number(i.lineTotal) * 10,
        category: cat.get(i.productId) ?? "سایر",
      })),
      shippingRial: Number(o.shippingCost) * 10,
      discountRial: Number(o.discountAmount) * 10,
      feeRial: Number(o.installmentFee) * 10,
      recipientName: o.recipientName,
      phone: o.phone,
      province: o.province,
      city: o.city,
      address: o.addressLine,
      postalCode: o.postalCode,
    };
  }

  async claim(storeId: string, authority: string, now: Date, staleBefore: Date, force = false): Promise<ClaimResult> {
    const p = await db.payment.findFirst({ where: { storeId, authority }, select: { id: true, orderId: true } });
    if (!p) return { ok: false, reason: "not_found" };
    return db.$transaction(async (tx) => {
      const o = await lockOrder(tx, storeId, p.orderId);
      const attempts = await lockAttempts(tx, storeId, p.orderId);
      const me = attempts.find((a) => a.id === p.id);
      if (!o || !me) return { ok: false as const, reason: "not_found" as const };
      if (me.status === "PAID") return { ok: false as const, reason: "paid" as const };
      if (me.status !== "CREATED" && me.status !== "VERIFYING") return { ok: false as const, reason: "failed" as const };
      // One verification per order at a time; one interrupted long ago (claimedAt before staleBefore) may be taken over.
      const live = (a: LockedAttempt) => a.status === "VERIFYING" && a.claimedAt !== null && a.claimedAt >= staleBefore;
      if (attempts.some(live)) return { ok: false as const, reason: "busy" as const };
      // A lost verify answer may mean captured money: such an attempt is verified again whatever happened to the order since. So is every
      // attempt of a gateway that does not refund unverified payments (`force`, review D35c-1): captured money becomes REFUND_REQUIRED.
      if (me.verifySentAt === null && !force) {
        if (attempts.some((a) => a.status === "PAID")) return { ok: false as const, reason: "paid" as const };
        if (o.status !== "AWAITING_PAYMENT") return { ok: false as const, reason: "closed" as const };
      }
      const r = await tx.payment.update({ where: { id: p.id }, data: { status: "VERIFYING", claimedAt: now, verifySentAt: me.verifySentAt ?? now }, select: attemptSelect });
      return { ok: true as const, attempt: toAttempt(r) };
    }, TX);
  }

  async settlePaid(attemptId: string, claimedAt: Date, r: { refId: string; cardPan: string | null; fee: number | null; code: number }, now: Date) {
    const p = await db.payment.findUnique({ where: { id: attemptId }, select: { storeId: true, orderId: true } });
    if (!p) return false;
    return db.$transaction(async (tx) => {
      const o = await lockOrder(tx, p.storeId, p.orderId);
      const attempts = await lockAttempts(tx, p.storeId, p.orderId);
      const me = attempts.find((a) => a.id === attemptId);
      if (!o || !me || me.status !== "VERIFYING" || me.claimedAt?.getTime() !== claimedAt.getTime()) return false as const;
      const paidElsewhere = attempts.some((a) => a.id !== attemptId && a.status === "PAID");
      const placed = o.status === "AWAITING_PAYMENT" && !paidElsewhere;
      await tx.payment.update({
        where: { id: attemptId },
        data: { status: placed ? "PAID" : "REFUND_REQUIRED", refId: r.refId, cardPan: r.cardPan, fee: r.fee === null ? null : BigInt(r.fee), lastCode: r.code, verifiedAt: now },
      });
      if (!placed) return "refund" as const;
      await tx.order.update({ where: { storeId_id: { storeId: p.storeId, id: p.orderId } }, data: { status: "PLACED" } });
      await tx.orderEvent.create({ data: { storeId: p.storeId, orderId: p.orderId, fromStatus: "AWAITING_PAYMENT", toStatus: "PLACED", actor: "SYSTEM", actorId: null, note: "پرداخت اینترنتی تأیید شد" } });
      await recordEvent({ tx }, { type: "order.placed", storeId: p.storeId, payload: { orderId: p.orderId, number: o.number } });
      // Other attempts that never sent a verify are closed (Zarinpal refunds any money in them); one with a lost answer stays open.
      await tx.payment.updateMany({ where: { storeId: p.storeId, orderId: p.orderId, status: "CREATED", verifySentAt: null, provider: { in: AUTO_REFUND } }, data: { status: "EXPIRED" } });
      return "placed" as const;
    }, TX);
  }

  async settleUnpaid(attemptId: string, status: "FAILED" | "EXPIRED", code: number | null, claimedAt?: Date | null) {
    const where: Prisma.PaymentWhereInput =
      claimedAt
        ? { id: attemptId, status: "VERIFYING", claimedAt }
        : status === "EXPIRED"
          ? { id: attemptId, status: "CREATED", verifySentAt: null } // never close an attempt whose verify answer was lost
          : { id: attemptId, status: { in: ["CREATED", "VERIFYING"] } };
    await db.payment.updateMany({ where, data: { status, lastCode: code, claimedAt: null, ...(status === "FAILED" ? { verifySentAt: null } : {}) } });
  }

  async release(attemptId: string, claimedAt: Date, code: number | null, answered: boolean) {
    await db.payment.updateMany({
      where: { id: attemptId, status: "VERIFYING", claimedAt },
      data: { status: "CREATED", claimedAt: null, lastCode: code, ...(answered ? { verifySentAt: null } : {}) },
    });
  }

  async defer(attemptId: string, next: Date) {
    await db.payment.updateMany({ where: { id: attemptId, status: "CREATED" }, data: { nextCheckAt: next, checks: { increment: 1 } } });
  }

  async pending(now: Date, olderThan: Date, staleBefore: Date, limit: number) {
    const rows = await db.payment.findMany({
      where: { OR: [{ status: "CREATED", createdAt: { lt: olderThan }, nextCheckAt: { lte: now } }, { status: "VERIFYING", claimedAt: { lt: staleBefore } }] },
      select: attemptSelect,
      orderBy: { nextCheckAt: "asc" },
      take: limit,
    });
    return rows.map(toAttempt);
  }

  async openAttempts(storeId: string, orderId: string) {
    const rows = await db.payment.findMany({ where: { storeId, orderId, status: { in: ["CREATED", "VERIFYING"] } }, select: attemptSelect, orderBy: { createdAt: "asc" } });
    return rows.map(toAttempt);
  }

  async expirable(before: Date, limit: number) {
    const rows = await db.order.findMany({
      // Orders whose card-to-card receipt waits for the merchant are not picked (they would crowd out the others on every run).
      where: { status: "AWAITING_PAYMENT", paymentDeadline: { lt: before }, receipts: { none: { status: "SUBMITTED" } } },
      select: { storeId: true, id: true },
      orderBy: { paymentDeadline: "asc" },
      take: limit,
    });
    return rows.map((r) => ({ storeId: r.storeId, orderId: r.id }));
  }

  async expire(storeId: string, orderId: string, before: Date) {
    return db.$transaction(async (tx) => {
      const o = await lockOrder(tx, storeId, orderId);
      if (!o || o.status !== "AWAITING_PAYMENT" || !o.paymentDeadline || o.paymentDeadline >= before) return false;
      if ((await lockAttempts(tx, storeId, orderId)).some(holdsMoney)) return false;
      // D35b-1: a card-to-card receipt waiting for the merchant keeps the order (the shopper may already have paid).
      if (await tx.transferReceipt.count({ where: { storeId, orderId, status: "SUBMITTED" } })) return false;
      // Attempts of gateways that refund by themselves are closed; the others stay open and are still verified (review D35c-1).
      await tx.payment.updateMany({ where: { storeId, orderId, status: "CREATED", provider: { in: AUTO_REFUND } }, data: { status: "EXPIRED" } });
      await tx.order.update({ where: { storeId_id: { storeId, id: orderId } }, data: { status: "EXPIRED" } });
      await tx.orderEvent.create({ data: { storeId, orderId, fromStatus: "AWAITING_PAYMENT", toStatus: "EXPIRED", actor: "SYSTEM", actorId: null, note: "مهلت پرداخت تمام شد" } });
      await restockReservationInTx({ tx }, storeId, orderId);
      await releaseDiscountInTx({ tx }, storeId, orderId); // phase 5.1: the code's use comes back
      await recordEvent({ tx }, { type: "order.status_changed", storeId, payload: { orderId, from: "AWAITING_PAYMENT", to: "EXPIRED", actor: "SYSTEM" } });
      return true;
    }, TX);
  }

  async labelOf(storeId: string) {
    return (await db.domain.findFirst({ where: { storeId, kind: "SUBDOMAIN" }, select: { host: true } }))?.host ?? null;
  }

  async forOrder(storeId: string, orderId: string) {
    return db.payment.findMany({
      where: { storeId, orderId },
      select: { status: true, refId: true, cardPan: true, createdAt: true, verifiedAt: true },
      orderBy: { createdAt: "asc" },
    });
  }
}
