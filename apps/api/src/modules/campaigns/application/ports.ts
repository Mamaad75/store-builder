import type { CampaignInput, Occasion, SpinResult, WheelInput, WheelPrize, WheelSegment } from "@store-builder/shared/modules/campaigns/campaigns";

export interface CampaignRow {
  id: string;
  title: string;
  occasion: Occasion;
  startsAt: string;
  endsAt: string;
  active: boolean;
  createdAt: string;
  items: { productId: string; percent: number; name: string; price: number; onSale: boolean }[];
}

export interface WheelRow {
  id: string;
  title: string;
  occasion: Occasion;
  active: boolean;
  startsAt: string | null;
  endsAt: string | null;
  segments: WheelSegment[];
  codeValidDays: number;
  minOrder: number | null;
  maxDiscount: number | null;
  round: number;
  updatedAt: string;
}

export interface SpinRow {
  round: number;
  label: string;
  prize: WheelPrize;
  value: number;
  code: string | null;
  expiresAt: string | null;
  createdAt: string;
  customer: { name: string | null; phone: string };
  used: boolean;
}

export interface CampaignsStore {
  list(storeId: string): Promise<CampaignRow[]>;
  ownProducts(storeId: string, ids: string[]): Promise<Set<string>>;
  create(storeId: string, d: CampaignInput, max: number): Promise<CampaignRow | "limit">;
  update(storeId: string, id: string, d: CampaignInput): Promise<CampaignRow | null>;
  remove(storeId: string, id: string): Promise<boolean>;
  wheel(storeId: string): Promise<WheelRow | null>;
  saveWheel(storeId: string, d: WheelInput): Promise<WheelRow>;
  newRound(storeId: string): Promise<WheelRow | null>;
  removeWheel(storeId: string): Promise<boolean>;
  spins(storeId: string, wheelId: string, limit: number): Promise<{ total: number; won: number; used: number; recent: SpinRow[] }>;
  mySpin(storeId: string, wheelId: string, round: number, customerId: string): Promise<SpinResult | null>;
  spin(storeId: string, w: WheelRow, customerId: string, now: Date): Promise<SpinResult | "already">;
}

/** The rate limiter, as this module needs it (the key is already scoped by the composition). */
export interface SpinLimiter {
  consume(key: string, rule: { limit: number; windowSeconds: number }): Promise<{ allowed: boolean; retryAfterSeconds: number }>;
}
