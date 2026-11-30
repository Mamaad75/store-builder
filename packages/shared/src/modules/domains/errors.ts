/** The host is another store's domain (verified, or claimed in the last 72 hours) (HTTP 409). */
export class CustomDomainTakenError extends Error {
  constructor() {
    super("custom domain taken");
    this.name = "CustomDomainTakenError";
  }
}
/** The store already has a custom domain; remove it first (HTTP 409). */
export class CustomDomainLimitError extends Error {
  constructor() {
    super("custom domain limit");
    this.name = "CustomDomainLimitError";
  }
}
/** Too many DNS checks in a short time (HTTP 429). */
export class DomainCheckRateLimitedError extends Error {
  constructor(public readonly retryAfterSeconds: number) {
    super("domain check rate limited");
    this.name = "DomainCheckRateLimitedError";
  }
}

export const DOMAIN_ERROR_MESSAGES: Record<string, string> = {
  CustomDomainTakenError: "این دامنه به فروشگاه دیگری متصل است.",
  CustomDomainLimitError: "این فروشگاه یک دامنه‌ی اختصاصی دارد؛ برای دامنه‌ی تازه، اول دامنه‌ی فعلی را حذف کنید.",
  DomainCheckRateLimitedError: "بررسی‌های پشت‌سرهم زیاد بود؛ چند دقیقه بعد دوباره امتحان کنید.",
};
