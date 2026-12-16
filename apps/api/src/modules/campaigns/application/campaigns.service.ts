import {
  MAX_CAMPAIGNS_PER_STORE,
  WHEEL_SPIN_RULE,
  campaignInputSchema,
  wheelInputSchema,
  wheelOpen,
  type CampaignState,
  type PublicWheel,
  type SpinResult,
} from "@store-builder/shared/modules/campaigns/campaigns";
import { CampaignLimitError, WheelAlreadySpunError, WheelClosedError, WheelRateLimitedError } from "@store-builder/shared/modules/campaigns/errors";
import { NotFoundError, ValidationError } from "@store-builder/shared/modules/stores/errors";
import type { z } from "zod";
import { fieldErrorsOf, publicSlices, withState } from "../domain/campaigns.js";
import type { CampaignRow, CampaignsStore, SpinLimiter, WheelRow } from "./ports.js";

const ID_RE = /^[a-z0-9]{1,64}$/;
/** How many recent spins the merchant sees. */
export const RECENT_SPINS = 50;

function parse<T extends z.ZodType>(schema: T, body: unknown): z.output<T> {
  const r = schema.safeParse(body);
  if (!r.success) throw new ValidationError(fieldErrorsOf(r.error.issues));
  return r.data;
}

/**
 * Seasonal campaigns: the merchant's flash deals and wheel (`discounts.manage`), and the shopper's spin. Pricing itself is not here: the
 * public price reads apply running deals (publishing currentPrices); this service only clears that cache after a change.
 */
export class CampaignsService {
  constructor(
    private readonly repo: CampaignsStore,
    private readonly limiter: SpinLimiter,
    private readonly onDealsChanged: (storeId: string) => void,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  // ---------------------------------------------------------------- flash deals (merchant)

  async list(a: { storeId: string }): Promise<(CampaignRow & { state: CampaignState })[]> {
    const now = this.clock();
    return (await this.repo.list(a.storeId)).map((c) => withState(c, now));
  }

  private async input(storeId: string, body: unknown) {
    const d = parse(campaignInputSchema, body);
    const own = await this.repo.ownProducts(storeId, d.items.map((i) => i.productId));
    if (own.size !== d.items.length) throw new ValidationError({ items: ["محصولی که در این فروشگاه نیست انتخاب شده است"] });
    return d;
  }

  async create(a: { storeId: string }, body: unknown) {
    const r = await this.repo.create(a.storeId, await this.input(a.storeId, body), MAX_CAMPAIGNS_PER_STORE);
    if (r === "limit") throw new CampaignLimitError(MAX_CAMPAIGNS_PER_STORE);
    this.onDealsChanged(a.storeId);
    return withState(r, this.clock());
  }

  async update(a: { storeId: string }, id: string, body: unknown) {
    if (!ID_RE.test(id)) throw new NotFoundError();
    const r = await this.repo.update(a.storeId, id, await this.input(a.storeId, body));
    if (!r) throw new NotFoundError();
    this.onDealsChanged(a.storeId);
    return withState(r, this.clock());
  }

  async remove(a: { storeId: string }, id: string): Promise<void> {
    if (!ID_RE.test(id) || !(await this.repo.remove(a.storeId, id))) throw new NotFoundError();
    this.onDealsChanged(a.storeId);
  }

  // ---------------------------------------------------------------- wheel (merchant)

  async wheel(a: { storeId: string }) {
    const w = await this.repo.wheel(a.storeId);
    if (!w) return { wheel: null, open: false, stats: null, recent: [] };
    const s = await this.repo.spins(a.storeId, w.id, RECENT_SPINS);
    return { wheel: w, open: wheelOpen(w, this.clock()), stats: { spins: s.total, won: s.won, used: s.used }, recent: s.recent };
  }

  async saveWheel(a: { storeId: string }, body: unknown) {
    await this.repo.saveWheel(a.storeId, parse(wheelInputSchema, body));
    return this.wheel(a);
  }

  /** Everyone may spin again (earlier codes stay valid until they expire). */
  async newRound(a: { storeId: string }) {
    if (!(await this.repo.newRound(a.storeId))) throw new NotFoundError();
    return this.wheel(a);
  }

  async removeWheel(a: { storeId: string }): Promise<void> {
    if (!(await this.repo.removeWheel(a.storeId))) throw new NotFoundError();
  }

  // ---------------------------------------------------------------- wheel (shopper)

  private async openWheel(storeId: string): Promise<WheelRow | null> {
    const w = await this.repo.wheel(storeId);
    return w && wheelOpen(w, this.clock()) ? w : null;
  }

  /** The store's open wheel as the shopper sees it (no chances), with their own result of this round; null when there is none. */
  async publicWheel(storeId: string, customerId: string | null): Promise<PublicWheel | null> {
    const w = await this.openWheel(storeId);
    if (!w) return null;
    return {
      title: w.title,
      occasion: w.occasion,
      segments: publicSlices(w),
      codeValidDays: w.codeValidDays,
      minOrder: w.minOrder,
      mine: customerId ? await this.repo.mySpin(storeId, w.id, w.round, customerId) : null,
      signedIn: !!customerId,
    };
  }

  /** A signed-in customer's spin: once per round; limited per network per store. */
  async spin(storeId: string, customerId: string, ipKey: string): Promise<SpinResult> {
    const w = await this.openWheel(storeId);
    if (!w) throw new WheelClosedError();
    if (await this.repo.mySpin(storeId, w.id, w.round, customerId)) throw new WheelAlreadySpunError();
    const rl = await this.limiter.consume(`wheel:${storeId}:${ipKey}`, WHEEL_SPIN_RULE);
    if (!rl.allowed) throw new WheelRateLimitedError(rl.retryAfterSeconds);
    const r = await this.repo.spin(storeId, w, customerId, this.clock());
    if (r === "already") throw new WheelAlreadySpunError();
    return r;
  }
}
