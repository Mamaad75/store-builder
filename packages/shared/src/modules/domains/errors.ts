/** The host is another store's domain (verified, or claimed in the last 72 hours) (HTTP 409). */
export class CustomDomainTakenError extends Error {
  constructor() {
    super("این دامنه به فروشگاه دیگری متصل است. اگر دامنه مال شماست، با پشتیبانی تماس بگیرید.");
    this.name = "CustomDomainTakenError";
  }
}
/** The store already has a custom domain; remove it first (HTTP 409). */
export class CustomDomainLimitError extends Error {
  constructor() {
    super("این فروشگاه یک دامنه‌ی اختصاصی دارد؛ برای دامنه‌ی تازه، اول دامنه‌ی فعلی را حذف کنید.");
    this.name = "CustomDomainLimitError";
  }
}
/** Too many DNS checks in a short time (HTTP 429). */
export class DomainCheckRateLimitedError extends Error {
  constructor(public readonly retryAfterSeconds: number = 60) {
    super("بررسی‌های پشت‌سرهم زیاد بود؛ چند دقیقه بعد دوباره امتحان کنید.");
    this.name = "DomainCheckRateLimitedError";
  }
}
/** Our DNS hosting (the nameservers) did not answer while creating or changing a zone (HTTP 503). */
export class DnsHostingUnavailableError extends Error {
  constructor() {
    super("سرویس DNS ما موقتاً پاسخ نداد؛ چند دقیقه بعد دوباره امتحان کنید.");
    this.name = "DnsHostingUnavailableError";
  }
}
