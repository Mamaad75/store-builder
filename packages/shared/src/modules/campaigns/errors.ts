/** Campaign errors (flash deals and the wheel). The messages are what the merchant or shopper reads. */

/** The store has the most campaigns allowed; delete an old one (HTTP 409). */
export class CampaignLimitError extends Error {
  constructor(public readonly max: number = 30) {
    super(`حداکثر ${max.toLocaleString("fa-IR")} کمپین در هر فروشگاه؛ کمپین‌های تمام‌شده را حذف کنید.`);
    this.name = "CampaignLimitError";
  }
}

/** The store has no wheel, it is off, or outside its dates (HTTP 409). */
export class WheelClosedError extends Error {
  constructor() {
    super("گردونهٔ این فروشگاه الان فعال نیست.");
    this.name = "WheelClosedError";
  }
}

/** This customer already spun in this round (HTTP 409); the result stays on their wheel. */
export class WheelAlreadySpunError extends Error {
  constructor() {
    super("شما در این دور گردونه را چرخانده‌اید.");
    this.name = "WheelAlreadySpunError";
  }
}

/** Too many spins from one network (HTTP 429). */
export class WheelRateLimitedError extends Error {
  constructor(public readonly retryAfterSeconds: number = 60) {
    super("درخواست‌ها زیاد بود؛ کمی بعد دوباره امتحان کنید.");
    this.name = "WheelRateLimitedError";
  }
}
