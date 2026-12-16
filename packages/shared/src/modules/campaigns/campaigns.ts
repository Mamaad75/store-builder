import { z } from "zod";
import { digitsToAscii, normalizeFaText } from "../../lib/text.js";
import type { StorefrontData, StorefrontProduct } from "../../templates/storefront-data.js";

/**
 * Seasonal campaigns (owner request 2026-12-16): "پیشنهاد شگفت‌انگیز" (flash deals) and "گردونهٔ شانس" (a prize wheel), which a merchant
 * sets up for occasions such as Yalda, Black Friday or Nowruz. Pure: shared by the API (pricing, prizes) and the dashboard/storefront.
 *
 * Flash deals: a campaign has a start and an end and a list of products, each with a discount percent. While it runs, the product's price
 * on the storefront, in the cart, at checkout and in the Torob feed is the deal price (the same overlay everywhere), and the price before
 * the deal is shown struck through. Outside the window nothing changes. Prices are never stored: the overlay is computed per request.
 *
 * Wheel: a signed-in shopper spins once per round; the SERVER picks the prize by the merchant's weights and issues a single-use discount
 * code bound to that customer (another account cannot use it), valid for a few days. "Empty" slices are allowed.
 */

// ---------------------------------------------------------------- occasions

export const OCCASIONS = ["YALDA", "BLACK_FRIDAY", "NOWRUZ", "GENERAL"] as const;
export type Occasion = (typeof OCCASIONS)[number];
export const OCCASION_INFO: Readonly<Record<Occasion, { label: string; title: string; bg: string; fg: string; accent: string }>> = {
  YALDA: { label: "شب یلدا", title: "پیشنهاد شگفت‌انگیز یلدا", bg: "#7f1d1d", fg: "#ffffff", accent: "#fca5a5" },
  BLACK_FRIDAY: { label: "بلک فرایدی", title: "حراج بلک فرایدی", bg: "#111111", fg: "#ffffff", accent: "#facc15" },
  NOWRUZ: { label: "عید نوروز", title: "پیشنهاد ویژهٔ نوروز", bg: "#14532d", fg: "#ffffff", accent: "#86efac" },
  GENERAL: { label: "عمومی", title: "پیشنهاد شگفت‌انگیز", bg: "#be123c", fg: "#ffffff", accent: "#fecdd3" },
};

// ---------------------------------------------------------------- flash deals

export const MAX_CAMPAIGNS_PER_STORE = 30;
export const MAX_CAMPAIGN_ITEMS = 100;
export const MAX_DEAL_PERCENT = 90;
/** A campaign runs at most this long (a "flash" deal that never ends is just a price). */
export const MAX_CAMPAIGN_DAYS = 60;

const ID_RE = /^[a-z0-9]{1,64}$/;
const isoDate = (msg: string) => z.string({ error: msg }).datetime({ offset: true, error: msg }).transform((v) => new Date(v).toISOString());
const int = (msg: string, min: number, max: number) =>
  z.preprocess((v) => (typeof v === "string" ? Number(digitsToAscii(v)) : v), z.number({ error: msg }).int(msg).min(min, msg).max(max, msg));

export const campaignInputSchema = z
  .object({
    title: z.string({ error: "عنوان را وارد کنید" }).transform(normalizeFaText).pipe(z.string().min(2, "عنوان دست‌کم ۲ نویسه").max(60, "عنوان حداکثر ۶۰ نویسه")),
    occasion: z.enum(OCCASIONS, { error: "مناسبت را انتخاب کنید" }),
    startsAt: isoDate("زمان شروع را وارد کنید"),
    endsAt: isoDate("زمان پایان را وارد کنید"),
    active: z.boolean().optional().default(true),
    items: z
      .array(z.object({ productId: z.string().regex(ID_RE), percent: int(`درصد تخفیف بین ۱ و ${MAX_DEAL_PERCENT}`, 1, MAX_DEAL_PERCENT) }).strict())
      .min(1, "دست‌کم یک محصول انتخاب کنید")
      .max(MAX_CAMPAIGN_ITEMS, `حداکثر ${MAX_CAMPAIGN_ITEMS} محصول`),
  })
  .strict()
  .superRefine((d, ctx) => {
    const s = Date.parse(d.startsAt);
    const e = Date.parse(d.endsAt);
    if (e <= s) ctx.addIssue({ code: "custom", path: ["endsAt"], message: "پایان باید بعد از شروع باشد" });
    else if (e - s > MAX_CAMPAIGN_DAYS * 86_400_000) ctx.addIssue({ code: "custom", path: ["endsAt"], message: `یک کمپین حداکثر ${MAX_CAMPAIGN_DAYS} روز است` });
    if (new Set(d.items.map((i) => i.productId)).size !== d.items.length) ctx.addIssue({ code: "custom", path: ["items"], message: "هر محصول یک بار" });
  });
export type CampaignInput = z.output<typeof campaignInputSchema>;

export type CampaignState = "scheduled" | "running" | "ended" | "off";
export function campaignState(c: { active: boolean; startsAt: string; endsAt: string }, now: Date): CampaignState {
  if (!c.active) return "off";
  if (now < new Date(c.startsAt)) return "scheduled";
  if (now >= new Date(c.endsAt)) return "ended";
  return "running";
}
export const CAMPAIGN_STATE_LABELS: Readonly<Record<CampaignState, string>> = { scheduled: "زمان‌بندی‌شده", running: "در حال اجرا", ended: "تمام‌شده", off: "خاموش" };

/**
 * The deal price: the percent off, rounded DOWN to whole thousand toman for prices of 10,000 and more (the shopper never pays more than
 * the stated percent), never below 1 toman. The same function prices the storefront, the cart and the order.
 */
export function dealPrice(price: number, percent: number): number {
  const raw = (price * (100 - percent)) / 100;
  const rounded = raw >= 10_000 ? Math.floor(raw / 1000) * 1000 : Math.floor(raw);
  return Math.max(1, Math.min(price, rounded));
}

/** One product's deal of one RUNNING campaign (what the overlay needs). */
export interface ActiveDeal {
  productId: string;
  percent: number;
  endsAt: string;
  title: string;
  occasion: Occasion;
}

/** A campaign row with its items, as stored. */
export interface CampaignDeals {
  title: string;
  occasion: Occasion;
  startsAt: string;
  endsAt: string;
  active: boolean;
  items: { productId: string; percent: number }[];
}

/** The best running deal of each product at `now`: the highest percent; on a tie the one ending first (honest countdown). */
export function runningDeals(campaigns: CampaignDeals[], now: Date): Map<string, ActiveDeal> {
  const out = new Map<string, ActiveDeal>();
  for (const c of campaigns) {
    if (campaignState(c, now) !== "running") continue;
    for (const i of c.items) {
      const prev = out.get(i.productId);
      if (!prev || i.percent > prev.percent || (i.percent === prev.percent && c.endsAt < prev.endsAt)) {
        out.set(i.productId, { productId: i.productId, percent: i.percent, endsAt: c.endsAt, title: c.title, occasion: c.occasion });
      }
    }
  }
  return out;
}

function dealOne(p: StorefrontProduct, d: ActiveDeal): StorefrontProduct {
  const deal = { percent: d.percent, endsAt: d.endsAt, title: d.title, occasion: d.occasion };
  if (p.variants.length > 0) {
    const variants = p.variants.map((v) => {
      const price = dealPrice(v.price, d.percent);
      if (price >= v.price) return v;
      return { ...v, price, compareAtPrice: Math.max(v.compareAtPrice ?? 0, v.price) };
    });
    return { ...p, variants, price: Math.min(...variants.map((v) => v.price)), deal };
  }
  const price = dealPrice(p.price, d.percent);
  if (price >= p.price) return p;
  return { ...p, price, compareAtPrice: Math.max(p.compareAtPrice ?? 0, p.price), deal };
}

/**
 * The published data with the running deals applied (after the live linked prices: a deal takes its percent off the CURRENT price).
 * Returns a NEW object and touches only published products; the struck-through price is the price before the deal (or the merchant's own
 * higher "price before discount").
 */
export function withDeals(data: StorefrontData, deals: Map<string, ActiveDeal>): StorefrontData {
  if (deals.size === 0) return data;
  let changed = false;
  const products = data.products.map((p) => {
    const d = deals.get(p.id);
    if (!d) return p;
    const next = dealOne(p, d);
    if (next !== p) changed = true;
    return next;
  });
  return changed ? { ...data, products } : data;
}

/** The soonest-ending running deal of the store (the storefront banner counts down to it), or null. */
export function headlineDeal(data: StorefrontData): { title: string; occasion: Occasion; endsAt: string; count: number; maxPercent: number } | null {
  const withDeal = data.products.filter((p) => p.deal);
  if (withDeal.length === 0) return null;
  const first = withDeal.reduce((a, b) => (a.deal!.endsAt <= b.deal!.endsAt ? a : b)).deal!;
  return { title: first.title, occasion: first.occasion, endsAt: first.endsAt, count: withDeal.length, maxPercent: Math.max(...withDeal.map((p) => p.deal!.percent)) };
}

// ---------------------------------------------------------------- wheel

export const WHEEL_PRIZES = ["PERCENT", "FIXED", "FREE_SHIPPING", "NONE"] as const;
export type WheelPrize = (typeof WHEEL_PRIZES)[number];
export const WHEEL_PRIZE_LABELS: Readonly<Record<WheelPrize, string>> = { PERCENT: "تخفیف درصدی", FIXED: "تخفیف مبلغی", FREE_SHIPPING: "ارسال رایگان", NONE: "پوچ (بدون جایزه)" };
export const MIN_SEGMENTS = 3;
export const MAX_SEGMENTS = 10;
/** Slice colours, used in order; the wheel alternates them. */
export const WHEEL_COLORS = ["#e11d48", "#f59e0b", "#10b981", "#3b82f6", "#8b5cf6", "#ec4899", "#14b8a6", "#f97316", "#6366f1", "#84cc16"] as const;
/** Spins tried per network per store per hour (beyond one per customer, this throttles scripted sign-ups). */
export const WHEEL_SPIN_RULE = { limit: 10, windowSeconds: 3600 } as const;

export const wheelSegmentSchema = z
  .object({
    label: z.string({ error: "متن بخش را وارد کنید" }).transform(normalizeFaText).pipe(z.string().min(1, "متن بخش را وارد کنید").max(24, "متن بخش حداکثر ۲۴ نویسه")),
    prize: z.enum(WHEEL_PRIZES),
    /** PERCENT: 1..90; FIXED: toman (>= 1,000); others: 0. */
    value: int("مقدار جایزه نامعتبر است", 0, 1_000_000_000).optional().default(0),
    /** Relative chance (0 = never lands). */
    weight: int("شانس هر بخش عددی از ۰ تا ۱۰۰۰ است", 0, 1000),
  })
  .strict()
  .superRefine((s, ctx) => {
    if (s.prize === "PERCENT" && (s.value < 1 || s.value > MAX_DEAL_PERCENT)) ctx.addIssue({ code: "custom", path: ["value"], message: `درصد بین ۱ و ${MAX_DEAL_PERCENT}` });
    if (s.prize === "FIXED" && s.value < 1000) ctx.addIssue({ code: "custom", path: ["value"], message: "مبلغ دست‌کم ۱٬۰۰۰ تومان" });
  })
  .transform((s) => ({ ...s, value: s.prize === "PERCENT" || s.prize === "FIXED" ? s.value : 0 }));
export type WheelSegment = z.output<typeof wheelSegmentSchema>;

const optionalToman = z
  .union([z.null(), z.literal(""), int("مبلغ نامعتبر است", 0, 1_000_000_000)])
  .optional()
  .transform((v) => (v === "" || v === undefined || v === 0 ? null : v));
const optionalDate = z
  .union([z.null(), z.literal(""), z.string().datetime({ offset: true, error: "تاریخ نامعتبر است" })])
  .optional()
  .transform((v) => (v ? new Date(v).toISOString() : null));

export const wheelInputSchema = z
  .object({
    title: z.string({ error: "عنوان را وارد کنید" }).transform(normalizeFaText).pipe(z.string().min(2, "عنوان دست‌کم ۲ نویسه").max(60, "عنوان حداکثر ۶۰ نویسه")),
    occasion: z.enum(OCCASIONS).optional().default("GENERAL"),
    active: z.boolean().optional().default(true),
    startsAt: optionalDate,
    endsAt: optionalDate,
    segments: z.array(wheelSegmentSchema).min(MIN_SEGMENTS, `دست‌کم ${MIN_SEGMENTS} بخش`).max(MAX_SEGMENTS, `حداکثر ${MAX_SEGMENTS} بخش`),
    /** How many days a won code stays valid. */
    codeValidDays: int("اعتبار کد بین ۱ و ۳۰ روز", 1, 30).optional().default(3),
    /** The smallest order a won code applies to (null = any). */
    minOrder: optionalToman,
    /** PERCENT prizes: the largest discount in toman (null = none). */
    maxDiscount: optionalToman,
  })
  .strict()
  .superRefine((d, ctx) => {
    if (d.segments.reduce((s, x) => s + x.weight, 0) <= 0) ctx.addIssue({ code: "custom", path: ["segments"], message: "دست‌کم یک بخش باید شانس داشته باشد" });
    if (d.startsAt && d.endsAt && d.endsAt <= d.startsAt) ctx.addIssue({ code: "custom", path: ["endsAt"], message: "پایان باید بعد از شروع باشد" });
  });
export type WheelInput = z.output<typeof wheelInputSchema>;

export function wheelOpen(w: { active: boolean; startsAt: string | null; endsAt: string | null }, now: Date): boolean {
  return w.active && (!w.startsAt || now >= new Date(w.startsAt)) && (!w.endsAt || now < new Date(w.endsAt));
}

/** The slice for a random integer r in [0, total weight): the slices in order, each taking `weight` numbers. */
export function pickSegment(segments: readonly { weight: number }[], r: number): number {
  let acc = 0;
  for (let i = 0; i < segments.length; i++) {
    acc += segments[i]!.weight;
    if (r < acc) return i;
  }
  return segments.length - 1;
}

/** Each slice's chance in percent (for the merchant's form), one decimal. */
export function chances(segments: readonly { weight: number }[]): number[] {
  const total = segments.reduce((s, x) => s + x.weight, 0);
  return segments.map((s) => (total > 0 ? Math.round((s.weight / total) * 1000) / 10 : 0));
}

/** Prize codes: "WIN" + 7 characters without look-alikes (0/O, 1/I); matches the discount code shape. */
export const PRIZE_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function prizeCode(randomIndex: (n: number) => number): string {
  let s = "WIN";
  for (let i = 0; i < 7; i++) s += PRIZE_CODE_ALPHABET[randomIndex(PRIZE_CODE_ALPHABET.length)];
  return s;
}

/** What the shopper sees of a wheel (no weights: chances are the merchant's business). */
export interface PublicWheel {
  title: string;
  occasion: Occasion;
  segments: { label: string; color: string }[];
  codeValidDays: number;
  minOrder: number | null;
  /** The signed-in customer's result in this round, if they already spun. */
  mine: SpinResult | null;
  signedIn: boolean;
}

export interface SpinResult {
  segment: number;
  label: string;
  prize: WheelPrize;
  value: number;
  /** The won code (null for an empty slice). */
  code: string | null;
  expiresAt: string | null;
}

export function prizeText(prize: WheelPrize, value: number): string {
  if (prize === "PERCENT") return `${value.toLocaleString("fa-IR")}٪ تخفیف`;
  if (prize === "FIXED") return `${value.toLocaleString("fa-IR")} تومان تخفیف`;
  if (prize === "FREE_SHIPPING") return "ارسال رایگان";
  return "این بار پوچ";
}
