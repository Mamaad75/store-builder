import { createHash } from "node:crypto";
import { GATEWAY_REF_RE, TOROBPAY_TOKEN_RE, parseTorobPayCredentials, type TorobPayCredentials } from "@store-builder/shared/modules/orders/orders";
import type { GatewayProbe, GatewayRequest, GatewayVerify, PaymentGateway, VerifyResult } from "../application/ports.js";

/**
 * Torob Pay credit (installment) gateway, "CPG" API v1.3.31, per the merchant documentation Torob Pay hands to its merchants:
 *  - POST /api/online/v1/oauth/token, Basic base64(client_id:client_secret), {username, password} -> {access_token} (a JWT, 1 hour);
 *    every other call sends it as a Bearer token. Answers are {successful: true, response} or {successful: false, error: {code, ...}}.
 *  - GET  /api/online/offer/v1/eligible?amount=<rial> -> {eligible}: whether the credit option may be shown (200,000..1,000,000,000 rial).
 *  - POST /api/online/payment/v1/token {amount, discountAmount, mobile, paymentMethodTypeDto: "ONLINE_CREDIT", returnURL, transactionId,
 *    cartList: [one cart], address, postalCode, customer_full_name, city, province, registration_phone_number} -> {paymentToken,
 *    paymentPageUrl}; the buyer is sent to paymentPageUrl. Unused for 15 minutes, the order fails by itself.
 *  - the buyer comes back by a form POST to returnURL: transactionId, state OK|FAILED, amount (the store's proxy turns it into a GET).
 *  - POST /api/online/payment/v1/verify {paymentToken}: W_FOR_VERIFY -> W_FOR_SETTLE. NOT verified within 10 minutes, the purchase
 *    fails and the buyer gets the money back (so an attempt never verified is refunded by Torob Pay itself, as with Zarinpal).
 *  - POST /api/online/payment/v1/settle {paymentToken}: W_FOR_SETTLE -> ONGOING; required the same day (Torob Pay settles by itself
 *    after 10 minutes). Called right after verify, best effort.
 *  - GET  /api/online/payment/v1/status?paymentToken= -> {status: PENDING | VERIFY | SETTLE | REVERT, amount, transactionId}.
 *  - POST /api/online/payment/v1/cancel {paymentToken}: a settled purchase is cancelled (money and installments back to the buyer).
 * There is no sandbox: every session is real.
 *
 * Security: one fixed host (a configurable one only for development and tests), HTTPS only, redirects refused, answers size-capped
 * and parsed defensively; the payment page address must be HTTPS on a Torob host; no error from here carries a body, a URL, the
 * credentials or the provider's message. The access token is cached in memory per credential set (by its hash), for 50 minutes.
 */
const HOST = "https://cpg.torobpay.com";
const MAX_BYTES = 64 * 1024;
const TOKEN_TTL_MS = 50 * 60_000;
/** The hosts the buyer may be sent to (the documentation names none: its example is example.com). */
export const TOROBPAY_PAGE_HOST_RE = /^(?:[a-z0-9-]+\.)*(?:torobpay\.com|torob\.com)$/;
/** Errors that settle an attempt as NOT paid: no order for this token (1007), an invalid token (1005). */
const DEFINITE_FAILURES = new Set([1005, 1007]);
/** The order is not in the state the call needs (1053): its status tells what to do. */
const INVALID_STATE = 1053;
/** Not authenticated (1000) or the cached access token expired: a new one is fetched once. */
const AUTH_ERRORS = new Set([1000]);

export interface TorobPayOptions {
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  /** Development and tests only: a local fake gateway instead of the real host. */
  baseUrlOverride?: string;
  clock?: () => number;
  /** Where refusals of the payment-token call are reported (the server log): HTTP status, Torob Pay's code and message, never a key. */
  report?: (stage: "request" | "verify", d: { http: number | null; code: number | null; message?: string }) => void;
}

/** A refusal carries Torob Pay's code and its own short message (for the merchant's "test connection" and the server log only). */
type Answer = { http: number; ok: true; response: Record<string, unknown> } | { http: number; ok: false; code: number | null; message?: string };
/** Why a call gave no answer we understand (for "test connection"; never a body value, only the names of its top-level fields). */
type Miss = { http: number | null; reason: "no_answer" | "not_json" | "unknown_shape"; keys?: string[] };

async function readCapped(res: Response): Promise<string | null> {
  if (Number(res.headers.get("content-length") ?? "0") > MAX_BYTES || !res.body) return null;
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  const buf = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    buf.set(c, off);
    off += c.byteLength;
  }
  return new TextDecoder().decode(buf);
}

/** Torob Pay's own short message of a refusal (error.message / user_message / message / detail), cleaned and capped. */
function messageOf(j: Record<string, unknown>): { message?: string } {
  const e = obj(j.error);
  const raw = [e.message, e.user_message, j.message, j.detail, j.error].find((v) => typeof v === "string" && v.trim());
  if (typeof raw !== "string") return {};
  return { message: raw.replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 200) };
}

const toInt = (v: unknown): number | null => (typeof v === "number" && Number.isInteger(v) ? v : typeof v === "string" && /^-?\d{1,6}$/.test(v) ? Number(v) : null);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
/** Text Torob Pay is given: control characters out, trimmed, capped. */
const text = (v: string, max: number) => v.replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim().slice(0, max);
/** 09xxxxxxxxx from +989xxxxxxxxx or 09xxxxxxxxx; else "". */
const mobile09 = (p: string) => (/^\+989\d{9}$/.test(p) ? `0${p.slice(3)}` : /^09\d{9}$/.test(p) ? p : "");

export class TorobPayGateway implements PaymentGateway {
  readonly needsDetails = true;
  private readonly tokens = new Map<string, { jwt: string; until: number }>();

  constructor(private readonly opts: TorobPayOptions = {}) {}

  private base(): string {
    return this.opts.baseUrlOverride ?? HOST;
  }

  private now(): number {
    return (this.opts.clock ?? Date.now)();
  }

  private async call(method: "GET" | "POST", path: string, headers: Record<string, string>, body?: unknown): Promise<Answer | null> {
    const r = await this.callRaw(method, path, headers, body);
    return "reason" in r ? null : r;
  }

  private async callRaw(method: "GET" | "POST", path: string, headers: Record<string, string>, body?: unknown): Promise<Answer | Miss> {
    let res: Response;
    try {
      res = await (this.opts.fetchImpl ?? fetch)(`${this.base()}${path}`, {
        method,
        redirect: "error",
        signal: AbortSignal.timeout(this.opts.timeoutMs ?? 10_000),
        headers: { accept: "application/json", ...(body === undefined ? {} : { "content-type": "application/json" }), ...headers },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch {
      return { http: null, reason: "no_answer" };
    }
    const raw = await readCapped(res).catch(() => null);
    if (raw === null) return { http: res.status, reason: "no_answer" };
    let j: Record<string, unknown>;
    try {
      j = obj(JSON.parse(raw));
    } catch {
      return { http: res.status, reason: "not_json" };
    }
    // The token call answers {access_token} without the envelope.
    if (path.endsWith("/oauth/token") && typeof j.access_token === "string") return { http: res.status, ok: true, response: j };
    if (j.successful === true) return { http: res.status, ok: true, response: obj(j.response) };
    if (j.successful === false) return { http: res.status, ok: false, code: toInt(obj(j.error).code), ...messageOf(j) };
    // A refusal outside the envelope (a 4xx/5xx with some JSON): its message, if it has one, is kept for diagnosis.
    if (!res.ok) return { http: res.status, ok: false, code: toInt(obj(j.error).code ?? j.code), ...messageOf(j) };
    // The documentation's own example of the eligibility answer is malformed: an answer that carries `eligible` without the envelope
    // is accepted as it is (only a successful HTTP status).
    if (res.ok && typeof j.eligible === "boolean") return { http: res.status, ok: true, response: j };
    if (res.ok && typeof obj(j.response).eligible === "boolean") return { http: res.status, ok: true, response: obj(j.response) };
    return { http: res.status, reason: "unknown_shape", keys: Object.keys(j).slice(0, 8).map((k) => k.slice(0, 40)) };
  }

  private key(c: TorobPayCredentials): string {
    return createHash("sha256").update(JSON.stringify([c.clientId, c.clientSecret, c.username, c.password]), "utf8").digest("hex");
  }

  /** A cached access token for these credentials, or a new one (null: refused or no answer). */
  private async jwt(c: TorobPayCredentials, fresh = false): Promise<string | null> {
    const t = await this.token(c, fresh);
    return "jwt" in t ? t.jwt : null;
  }

  /** The token call, with what went wrong when it fails (Torob Pay's code, or none when it did not answer). */
  private async token(c: TorobPayCredentials, fresh = false): Promise<{ jwt: string } | { answered: boolean; http: number | null; code: number | null }> {
    const k = this.key(c);
    const hit = this.tokens.get(k);
    if (!fresh && hit && hit.until > this.now()) return { jwt: hit.jwt };
    const basic = Buffer.from(`${c.clientId}:${c.clientSecret}`, "utf8").toString("base64");
    const r = await this.call("POST", "/api/online/v1/oauth/token", { authorization: `Basic ${basic}` }, { username: c.username, password: c.password });
    const jwt = r?.ok ? r.response.access_token : null;
    if (typeof jwt !== "string" || !/^[A-Za-z0-9._-]{10,4096}$/.test(jwt)) {
      this.tokens.delete(k);
      return { answered: r !== null, http: r?.http ?? null, code: r && !r.ok ? r.code : null };
    }
    if (this.tokens.size > 1000) this.tokens.clear(); // one entry per store using Torob Pay; never grows without bound
    this.tokens.set(k, { jwt, until: this.now() + TOKEN_TTL_MS });
    return { jwt };
  }

  /**
   * "Test connection" from the merchant's settings: a fresh token with these four values, then the eligibility of a sample amount. No
   * order is created at Torob Pay. Torob Pay's codes for the token call: 1017 / 1011 / 1000 = no merchant with this client id and
   * secret (or a malformed Basic header), 1023 = username or password missing, 1099 = merchant inactive; other refusals (a wrong
   * username or password is not documented) are reported as "rejected" with their code.
   */
  async probe(merchantId: string, amountRial: number): Promise<GatewayProbe> {
    const c = parseTorobPayCredentials(merchantId);
    if (!c) return { result: "wrong_credentials", code: null, eligible: null };
    const t = await this.token(c, true);
    if (!("jwt" in t)) {
      if (!t.answered) return { result: "unreachable", code: null, eligible: null };
      if (t.code === 1099) return { result: "inactive", code: t.code, eligible: null };
      if (t.code !== null && [1000, 1011, 1017, 1023].includes(t.code)) return { result: "wrong_credentials", code: t.code, eligible: null };
      return { result: "rejected", code: t.code ?? t.http, eligible: null };
    }
    // The sample eligibility question, with what came back when it is not a clear yes or no.
    const r = await this.authedRaw(merchantId, "GET", `/api/online/offer/v1/eligible?amount=${encodeURIComponent(String(amountRial))}`);
    if (r && !("reason" in r) && r.ok) return { result: "ok", code: null, eligible: r.response.eligible === true };
    if (r && !("reason" in r) && r.code === 1011) return { result: "ok", code: 1011, eligible: false };
    const detail = !r ? { reason: "no_answer" as const, http: null } : "reason" in r ? { reason: r.reason, http: r.http, ...(r.keys ? { keys: r.keys } : {}) } : { reason: "error" as const, http: r.http, ...(r.ok ? {} : r.message ? { message: r.message } : {}) };
    return { result: "ok", code: r && !("reason" in r) ? r.code : null, eligible: null, eligibility: detail };
  }

  /** An authenticated call; on an authentication error the token is fetched again once. */
  private async authed(merchantId: string, method: "GET" | "POST", path: string, body?: unknown): Promise<Answer | null> {
    const r = await this.authedRaw(merchantId, method, path, body);
    return r && !("reason" in r) ? r : null;
  }

  private async authedRaw(merchantId: string, method: "GET" | "POST", path: string, body?: unknown): Promise<Answer | Miss | null> {
    const c = parseTorobPayCredentials(merchantId);
    if (!c) return null;
    let jwt = await this.jwt(c);
    if (!jwt) return null;
    let r = await this.callRaw(method, path, { authorization: `Bearer ${jwt}` }, body);
    const authFailed = "reason" in r ? r.http === 401 : !r.ok && (r.http === 401 || (r.code !== null && AUTH_ERRORS.has(r.code)));
    if (authFailed) {
      jwt = await this.jwt(c, true);
      if (!jwt) return null;
      r = await this.callRaw(method, path, { authorization: `Bearer ${jwt}` }, body);
    }
    return r;
  }

  /** Never used: request() gives the page address of each session. */
  startUrl(): string {
    return `${this.base()}/`;
  }

  async eligible(q: { merchantId: string; amountRial: number }): Promise<boolean | null> {
    const r = await this.authed(q.merchantId, "GET", `/api/online/offer/v1/eligible?amount=${encodeURIComponent(String(q.amountRial))}`);
    if (!r) return null;
    if (r.ok) return r.response.eligible === true;
    return r.code === 1011 ? false : null; // 1011: the amount is outside the allowed range
  }

  async request(r: GatewayRequest): Promise<{ ok: true; authority: string; url: string } | { ok: false; code: number | null }> {
    const d = r.details;
    if (!d || !GATEWAY_REF_RE.TOROBPAY.test(r.attemptId)) return { ok: false, code: null };
    // The store's installment markup (if any) is one more cart line, so the cart adds up to what the buyer pays.
    const lines = d.feeRial > 0 ? [...d.items, { id: `fee-${r.attemptId}`, name: "افزایش قیمت خرید اقساطی", quantity: 1, unitRial: d.feeRial, lineRial: d.feeRial, category: "خدمات" }] : d.items;
    const itemsRial = lines.reduce((s, i) => s + i.unitRial * i.quantity, 0);
    // The cart's total is the items and shipping before the discount; the amount to pay is that minus the discount (= the order total).
    if (itemsRial + d.shippingRial - d.discountRial !== r.amountRial) return { ok: false, code: null };
    const phone = mobile09(d.phone);
    const res = await this.authed(r.merchantId, "POST", "/api/online/payment/v1/token", {
      amount: r.amountRial,
      discountAmount: d.discountRial,
      externalSourceAmount: 0,
      ...(phone ? { mobile: phone } : {}),
      paymentMethodTypeDto: "ONLINE_CREDIT",
      returnURL: r.callbackUrl,
      transactionId: r.attemptId,
      cartList: [
        {
          cartId: r.attemptId,
          totalAmount: itemsRial + d.shippingRial,
          taxAmount: 0,
          shippingAmount: d.shippingRial,
          isTaxIncluded: true,
          isShipmentIncluded: true,
          cartItems: lines.map((i) => ({ id: i.id, name: text(i.name, 200), count: i.quantity, amount: i.unitRial, category: text(i.category, 100) || "سایر", commissionType: 0 })),
        },
      ],
      address: text(d.address, 250),
      postalCode: d.postalCode,
      customer_full_name: text(d.recipientName, 80),
      city: text(d.city, 40),
      province: text(d.province, 32),
      registration_phone_number: phone,
    });
    if (!res) {
      this.opts.report?.("request", { http: null, code: null, message: "no answer, or an answer that could not be read" });
      return { ok: false, code: null };
    }
    if (!res.ok) {
      this.opts.report?.("request", { http: res.http, code: res.code, ...(res.message ? { message: res.message } : {}) });
      return { ok: false, code: res.code };
    }
    const token = res.response.paymentToken;
    const page = res.response.paymentPageUrl;
    if (typeof token !== "string" || !TOROBPAY_TOKEN_RE.test(token) || typeof page !== "string") return { ok: false, code: null };
    let u: URL;
    try {
      u = new URL(page);
    } catch {
      return { ok: false, code: null };
    }
    const devOk = this.opts.baseUrlOverride !== undefined && u.origin === new URL(this.opts.baseUrlOverride).origin;
    if (!devOk && (u.protocol !== "https:" || u.username || u.password || u.port || !TOROBPAY_PAGE_HOST_RE.test(u.hostname))) return { ok: false, code: null };
    return { ok: true, authority: token, url: u.toString() };
  }

  private async status(merchantId: string, token: string): Promise<"PENDING" | "VERIFY" | "SETTLE" | "REVERT" | null> {
    const r = await this.authed(merchantId, "GET", `/api/online/payment/v1/status?paymentToken=${encodeURIComponent(token)}`);
    if (!r?.ok) return null;
    const s = r.response.status;
    return s === "PENDING" || s === "VERIFY" || s === "SETTLE" || s === "REVERT" ? s : null;
  }

  private async settle(merchantId: string, token: string): Promise<void> {
    await this.authed(merchantId, "POST", "/api/online/payment/v1/settle", { paymentToken: token }); // best effort: Torob Pay settles by itself
  }

  async verify(v: GatewayVerify): Promise<VerifyResult> {
    const refId = v.attemptId && GATEWAY_REF_RE.TOROBPAY.test(v.attemptId) ? v.attemptId : v.authority.slice(0, 40);
    const r = await this.authed(v.merchantId, "POST", "/api/online/payment/v1/verify", { paymentToken: v.authority });
    if (!r) return { outcome: "unknown" };
    if (r.ok) {
      await this.settle(v.merchantId, v.authority);
      return { outcome: "paid", code: 0, refId, cardPan: null, fee: null };
    }
    if (r.code !== null && DEFINITE_FAILURES.has(r.code)) return { outcome: "failed", code: r.code };
    if (r.code !== INVALID_STATE) return { outcome: "unknown", code: r.code };
    // Not awaiting verification: verified before (a lost answer), still being paid, or failed. Its status says which.
    const s = await this.status(v.merchantId, v.authority);
    if (s === "VERIFY") {
      await this.settle(v.merchantId, v.authority);
      return { outcome: "paid", code: INVALID_STATE, refId, cardPan: null, fee: null };
    }
    if (s === "SETTLE") return { outcome: "paid", code: INVALID_STATE, refId, cardPan: null, fee: null };
    if (s === "REVERT") return { outcome: "failed", code: INVALID_STATE };
    if (s === "PENDING") return { outcome: "pending", code: INVALID_STATE };
    return { outcome: "unknown", code: INVALID_STATE };
  }

  async cancel(q: { merchantId: string; authority: string }): Promise<"cancelled" | "failed"> {
    const r = await this.authed(q.merchantId, "POST", "/api/online/payment/v1/cancel", { paymentToken: q.authority });
    if (r?.ok) return "cancelled";
    // Already cancelled or reverted earlier (a lost answer): the status says so.
    if (r && !r.ok && r.code === INVALID_STATE && (await this.status(q.merchantId, q.authority)) === "REVERT") return "cancelled";
    return "failed";
  }
}
