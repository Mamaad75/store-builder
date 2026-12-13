import { describe, expect, it } from "vitest";
import { torobPayCredentialSecret } from "@store-builder/shared/modules/orders/orders";
import type { GatewayRequest } from "../application/ports.js";
import { TorobPayGateway } from "./torobpay.js";

const CRED = { clientId: "client_id", clientSecret: "client_secret", username: "myuser", password: "mypassword" };
const MID = torobPayCredentialSecret(CRED);
const ATTEMPT = "a1b2c3d4e5f60718293a4b5c";
const TOKEN = "abc123xyz";
const PAGE = `https://pay.torobpay.com/payment/brief-details?payment_token=${TOKEN}`;

type Reply = { status?: number; body: unknown } | "throw";
type Call = { url: string; method: string; headers: Record<string, string>; body: any };

/** A fake Torob Pay: the token call answers a JWT unless `token` says otherwise; `answer` answers the rest by path. */
function fake(answer: (path: string, call: Call) => Reply, o: { token?: (n: number) => Reply; clock?: () => number } = {}) {
  const calls: Call[] = [];
  let tokens = 0;
  const fetchImpl = (async (url: string, init: RequestInit) => {
    const c: Call = { url, method: String(init.method), headers: init.headers as Record<string, string>, body: init.body ? JSON.parse(String(init.body)) : undefined };
    calls.push(c);
    const path = new URL(url).pathname;
    const a: Reply = path === "/api/online/v1/oauth/token" ? (o.token ?? ((n) => ({ body: { access_token: `eyJhbGciOiJ.jwt${n}.sig` } })))(++tokens) : answer(path, c);
    if (a === "throw") throw new TypeError("fetch failed");
    return new Response(JSON.stringify(a.body), { status: a.status ?? 200, headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;
  return { gw: new TorobPayGateway({ fetchImpl, ...(o.clock ? { clock: o.clock } : {}) }), calls };
}
const ok = (response: unknown): Reply => ({ body: { successful: true, response } });
const err = (status: number, code: number): Reply => ({ status, body: { successful: false, error: { code, message: "x", data: null, user_message: "پیام" } } });

const details = {
  items: [
    { id: "it1", name: "قهوه‮ ۲۵۰ گرمی", quantity: 2, unitRial: 1_000_000, lineRial: 2_000_000, category: "قهوه" },
    { id: "it2", name: "ماگ", quantity: 1, unitRial: 500_000, lineRial: 500_000, category: "سایر" },
  ],
  shippingRial: 300_000,
  discountRial: 200_000,
  feeRial: 0,
  recipientName: "علی رضایی",
  phone: "+989123456789",
  province: "تهران",
  city: "تهران",
  address: "خیابان آزادی، پلاک ۱",
  postalCode: "1234567890",
};
const req = (over: Partial<GatewayRequest> = {}): GatewayRequest => ({
  sandbox: false,
  merchantId: MID,
  amountRial: 2_600_000,
  description: "سفارش ۱۲",
  callbackUrl: "https://shop.example.com/checkout/payment/return/torobpay",
  orderRef: "12",
  attemptRef: ATTEMPT.slice(0, 8),
  attemptId: ATTEMPT,
  mobile: "09123456789",
  details,
  ...over,
});

describe("Torob Pay CPG adapter", () => {
  it("token: Basic client_id:client_secret, {username, password}; then a Bearer call to /payment/v1/token with the whole cart", async () => {
    const { gw, calls } = fake(() => ok({ paymentToken: TOKEN, paymentPageUrl: PAGE }));
    expect(await gw.request(req())).toEqual({ ok: true, authority: TOKEN, url: PAGE });
    expect(calls[0]!.url).toBe("https://cpg.torobpay.com/api/online/v1/oauth/token");
    expect(calls[0]!.headers.authorization).toBe(`Basic ${Buffer.from("client_id:client_secret").toString("base64")}`);
    expect(calls[0]!.body).toEqual({ username: "myuser", password: "mypassword" });
    expect(calls[1]!.url).toBe("https://cpg.torobpay.com/api/online/payment/v1/token");
    expect(calls[1]!.headers.authorization).toBe("Bearer eyJhbGciOiJ.jwt1.sig");
    expect(calls[1]!.body).toEqual({
      amount: 2_600_000,
      discountAmount: 200_000,
      externalSourceAmount: 0,
      mobile: "09123456789",
      paymentMethodTypeDto: "ONLINE_CREDIT",
      returnURL: "https://shop.example.com/checkout/payment/return/torobpay",
      transactionId: ATTEMPT,
      cartList: [
        {
          cartId: ATTEMPT,
          totalAmount: 2_800_000, // items 2,500,000 + shipping 300,000 (before the discount)
          taxAmount: 0,
          shippingAmount: 300_000,
          isTaxIncluded: true,
          isShipmentIncluded: true,
          cartItems: [
            { id: "it1", name: "قهوه ۲۵۰ گرمی", count: 2, amount: 1_000_000, category: "قهوه", commissionType: 0 }, // control characters out
            { id: "it2", name: "ماگ", count: 1, amount: 500_000, category: "سایر", commissionType: 0 },
          ],
        },
      ],
      address: "خیابان آزادی، پلاک ۱",
      postalCode: "1234567890",
      customer_full_name: "علی رضایی",
      city: "تهران",
      province: "تهران",
      registration_phone_number: "09123456789",
    });
  });

  it("the access token is reused for 50 minutes, then fetched again; an authentication error fetches a new one once", async () => {
    let now = 0;
    const { gw, calls } = fake(() => ok({ eligible: true }), { clock: () => now });
    await gw.eligible({ merchantId: MID, amountRial: 2_000_000 });
    await gw.eligible({ merchantId: MID, amountRial: 2_000_000 });
    expect(calls.filter((c) => c.url.endsWith("/oauth/token"))).toHaveLength(1);
    now = 51 * 60_000;
    await gw.eligible({ merchantId: MID, amountRial: 2_000_000 });
    expect(calls.filter((c) => c.url.endsWith("/oauth/token"))).toHaveLength(2);

    let first = true;
    const f2 = fake(() => (first ? ((first = false), err(401, 1000)) : ok({ eligible: true })));
    expect(await f2.gw.eligible({ merchantId: MID, amountRial: 2_000_000 })).toBe(true);
    expect(f2.calls.map((c) => new URL(c.url).pathname)).toEqual(["/api/online/v1/oauth/token", "/api/online/offer/v1/eligible", "/api/online/v1/oauth/token", "/api/online/offer/v1/eligible"]);
  });

  it("eligible: true only for {eligible: true}; 1011 (amount out of range) is false; no answer or a refused token is null", async () => {
    expect(await fake(() => ok({ eligible: true, title_message: "x" })).gw.eligible({ merchantId: MID, amountRial: 2_000_000 })).toBe(true);
    expect(await fake(() => ok({ eligible: false })).gw.eligible({ merchantId: MID, amountRial: 2_000_000 })).toBe(false);
    expect(await fake(() => err(400, 1011)).gw.eligible({ merchantId: MID, amountRial: 100 })).toBe(false);
    expect(await fake(() => "throw").gw.eligible({ merchantId: MID, amountRial: 2_000_000 })).toBeNull();
    expect(await fake(() => ok({}), { token: () => err(403, 1099) }).gw.eligible({ merchantId: MID, amountRial: 2_000_000 })).toBeNull();
    expect(await fake(() => ok({ eligible: true })).gw.eligible({ merchantId: "not json", amountRial: 2_000_000 })).toBeNull();
    const f = fake(() => ok({ eligible: true }));
    await f.gw.eligible({ merchantId: MID, amountRial: 2_000_000 });
    expect(f.calls[1]!.url).toBe("https://cpg.torobpay.com/api/online/offer/v1/eligible?amount=2000000");
  });

  it("request refuses: no details, totals that do not add up, a payment page off Torob's hosts or not HTTPS, a malformed token", async () => {
    const r = async (reply: Reply, over: Partial<GatewayRequest> = {}) => (await fake(() => reply).gw.request(req(over))).ok;
    expect(await r(ok({ paymentToken: TOKEN, paymentPageUrl: PAGE }), { details: null })).toBe(false);
    expect(await r(ok({ paymentToken: TOKEN, paymentPageUrl: PAGE }), { amountRial: 2_600_010 })).toBe(false);
    expect(await r(ok({ paymentToken: TOKEN, paymentPageUrl: PAGE }), { attemptId: "not-hex" })).toBe(false);
    expect(await r(ok({ paymentToken: TOKEN, paymentPageUrl: "https://evil.example.com/pay" }))).toBe(false);
    expect(await r(ok({ paymentToken: TOKEN, paymentPageUrl: "http://pay.torobpay.com/pay" }))).toBe(false);
    expect(await r(ok({ paymentToken: TOKEN, paymentPageUrl: "https://torobpay.com.evil.com/pay" }))).toBe(false);
    expect(await r(ok({ paymentToken: TOKEN, paymentPageUrl: "https://pay.torobpay.com:8443/pay" }))).toBe(false);
    expect(await r(ok({ paymentToken: "<script>", paymentPageUrl: PAGE }))).toBe(false);
    expect(await r(ok({ paymentToken: TOKEN, paymentPageUrl: "https://torob.com/pay/x" }))).toBe(true);
    expect(await fake(() => err(400, 1003)).gw.request(req())).toEqual({ ok: false, code: 1003 });
    expect(await fake(() => "throw").gw.request(req())).toEqual({ ok: false, code: null });
  });

  it("verify: success -> settle -> paid (our attempt id as reference); 1005/1007 fail; other errors are unknown", async () => {
    const f = fake(() => ok({ transactionId: ATTEMPT }));
    expect(await f.gw.verify({ sandbox: false, merchantId: MID, amountRial: 2_600_000, authority: TOKEN, attemptId: ATTEMPT })).toEqual({ outcome: "paid", code: 0, refId: ATTEMPT, cardPan: null, fee: null });
    expect(f.calls.slice(1).map((c) => [new URL(c.url).pathname, c.body])).toEqual([
      ["/api/online/payment/v1/verify", { paymentToken: TOKEN }],
      ["/api/online/payment/v1/settle", { paymentToken: TOKEN }],
    ]);
    const v = (reply: Reply) => fake(() => reply).gw.verify({ sandbox: false, merchantId: MID, amountRial: 1, authority: TOKEN, attemptId: ATTEMPT });
    expect(await v(err(400, 1005))).toEqual({ outcome: "failed", code: 1005 });
    expect(await v(err(404, 1007))).toEqual({ outcome: "failed", code: 1007 });
    expect(await v(err(400, 1048))).toEqual({ outcome: "unknown", code: 1048 });
    expect(await v(err(500, 9999))).toEqual({ outcome: "unknown", code: 9999 });
    expect(await v("throw")).toEqual({ outcome: "unknown" });
  });

  it("verify on 1053 (not awaiting verification) follows the status: SETTLE/VERIFY paid (VERIFY settled), PENDING pending, REVERT failed", async () => {
    const byStatus = async (status: string) => {
      const f = fake((path) => (path.endsWith("/verify") ? err(400, 1053) : path.endsWith("/status") ? ok({ status, amount: 2_600_000, transactionId: ATTEMPT }) : ok({ transactionId: ATTEMPT })));
      const r = await f.gw.verify({ sandbox: false, merchantId: MID, amountRial: 2_600_000, authority: TOKEN, attemptId: ATTEMPT });
      return { r, paths: f.calls.slice(1).map((c) => new URL(c.url).pathname) };
    };
    expect(await byStatus("SETTLE")).toEqual({ r: { outcome: "paid", code: 1053, refId: ATTEMPT, cardPan: null, fee: null }, paths: ["/api/online/payment/v1/verify", "/api/online/payment/v1/status"] });
    expect((await byStatus("VERIFY")).paths).toEqual(["/api/online/payment/v1/verify", "/api/online/payment/v1/status", "/api/online/payment/v1/settle"]);
    expect((await byStatus("VERIFY")).r.outcome).toBe("paid");
    expect((await byStatus("PENDING")).r).toEqual({ outcome: "pending", code: 1053 });
    expect((await byStatus("REVERT")).r).toEqual({ outcome: "failed", code: 1053 });
    expect((await byStatus("SOMETHING")).r).toEqual({ outcome: "unknown", code: 1053 });
  });

  it("cancel: success, or an earlier cancel seen through the status; anything else failed", async () => {
    const c = (verify: (path: string) => Reply) => fake(verify).gw.cancel({ merchantId: MID, authority: TOKEN });
    expect(await c(() => ok({ transactionId: ATTEMPT }))).toBe("cancelled");
    expect(await c((p) => (p.endsWith("/cancel") ? err(400, 1053) : ok({ status: "REVERT" })))).toBe("cancelled");
    expect(await c((p) => (p.endsWith("/cancel") ? err(400, 1053) : ok({ status: "SETTLE" })))).toBe("failed");
    expect(await c(() => err(400, 1065))).toBe("failed");
    expect(await c(() => "throw")).toBe("failed");
  });

  it("the store's installment markup is one more cart line, so the cart adds up to the amount paid", async () => {
    const { gw, calls } = fake(() => ok({ paymentToken: TOKEN, paymentPageUrl: PAGE }));
    const r = await gw.request(req({ amountRial: 2_800_000, details: { ...details, feeRial: 200_000 } }));
    expect(r.ok).toBe(true);
    const body = calls[1]!.body;
    expect(body.amount).toBe(2_800_000);
    expect(body.cartList[0].totalAmount).toBe(3_000_000); // items 2,500,000 + markup 200,000 + shipping 300,000
    expect(body.cartList[0].cartItems.at(-1)).toEqual({ id: `fee-${ATTEMPT}`, name: "افزایش قیمت خرید اقساطی", count: 1, amount: 200_000, category: "خدمات", commissionType: 0 });
    // an amount that leaves the markup out does not add up: refused before anything is sent
    expect((await fake(() => ok({ paymentToken: TOKEN, paymentPageUrl: PAGE })).gw.request(req({ amountRial: 2_600_000, details: { ...details, feeRial: 200_000 } }))).ok).toBe(false);
  });

  it("test connection: a fresh token and a sample eligibility; each refusal of the token call is told apart", async () => {
    const okRun = fake(() => ok({ eligible: true }));
    expect(await okRun.gw.probe(MID, 1_000_000)).toEqual({ result: "ok", code: null, eligible: true });
    expect(okRun.calls.map((c) => new URL(c.url).pathname)).toEqual(["/api/online/v1/oauth/token", "/api/online/offer/v1/eligible"]);
    expect(await fake(() => ok({ eligible: false })).gw.probe(MID, 1_000_000)).toMatchObject({ result: "ok", eligible: false });
    const t = (reply: Reply) => fake(() => ok({ eligible: true }), { token: () => reply }).gw.probe(MID, 1_000_000);
    expect(await t(err(404, 1017))).toEqual({ result: "wrong_credentials", code: 1017, eligible: null });
    expect(await t(err(403, 1011))).toMatchObject({ result: "wrong_credentials", code: 1011 });
    expect(await t(err(403, 1099))).toEqual({ result: "inactive", code: 1099, eligible: null });
    expect(await t(err(401, 1234))).toEqual({ result: "rejected", code: 1234, eligible: null });
    expect(await t({ status: 401, body: { detail: "bad" } })).toEqual({ result: "rejected", code: 401, eligible: null }); // a refusal outside the envelope: its HTTP status
    expect(await t("throw")).toEqual({ result: "unreachable", code: null, eligible: null });
    expect(await fake(() => ok({})).gw.probe("not json", 1_000_000)).toMatchObject({ result: "wrong_credentials" });
    // a cached token is never trusted for the test: the values are tried again
    const cached = fake(() => ok({ eligible: true }));
    await cached.gw.eligible({ merchantId: MID, amountRial: 1_000_000 });
    await cached.gw.probe(MID, 1_000_000);
    expect(cached.calls.filter((c) => c.url.endsWith("/oauth/token"))).toHaveLength(2);
  });

  it("eligibility outside the documented envelope: a bare {eligible} is read; an HTML page or another shape is reported (field names only)", async () => {
    const at = (reply: Reply | { raw: string; status?: number }) => {
      const calls: string[] = [];
      let n = 0;
      const fetchImpl = (async (url: string) => {
        calls.push(url);
        if (url.endsWith("/oauth/token")) return new Response(JSON.stringify({ access_token: `eyJhbGciOiJ.jwt${++n}.sig` }), { status: 200 });
        if (typeof reply === "object" && "raw" in reply) return new Response(reply.raw, { status: reply.status ?? 200 });
        if (reply === "throw") throw new TypeError("fetch failed");
        return new Response(JSON.stringify(reply.body), { status: reply.status ?? 200 });
      }) as unknown as typeof fetch;
      return new TorobPayGateway({ fetchImpl });
    };
    expect(await at({ body: { eligible: true, title_message: "x" } }).eligible({ merchantId: MID, amountRial: 1_000_000 })).toBe(true);
    expect(await at({ body: { response: { eligible: false } } }).eligible({ merchantId: MID, amountRial: 1_000_000 })).toBe(false);
    expect(await at({ body: { eligible: true } }).probe(MID, 1_000_000)).toEqual({ result: "ok", code: null, eligible: true });
    expect(await at({ raw: "<html>blocked</html>", status: 403 }).probe(MID, 1_000_000)).toEqual({ result: "ok", code: null, eligible: null, eligibility: { reason: "not_json", http: 403 } });
    expect(await at({ body: { status: "ok", data: { allowed: 1 } } }).probe(MID, 1_000_000)).toEqual({ result: "ok", code: null, eligible: null, eligibility: { reason: "unknown_shape", http: 200, keys: ["status", "data"] } });
    expect(await at({ body: { successful: false, error: { code: 1099 } }, status: 403 }).probe(MID, 1_000_000)).toEqual({ result: "ok", code: 1099, eligible: null, eligibility: { reason: "error", http: 403 } });
    expect(await at({ body: { eligible: true }, status: 500 }).eligible({ merchantId: MID, amountRial: 1 })).toBeNull(); // a failed status is never a yes
  });

  it("a refusal keeps Torob Pay's own message: shown by test connection, reported (never a key) when a payment cannot start", async () => {
    const forbidden: Reply = { status: 403, body: { successful: false, error: { message: "IP\u0000 not allowed", user_message: "x" } } };
    expect(await fake(() => forbidden).gw.probe(MID, 1_000_000)).toEqual({ result: "ok", code: null, eligible: null, eligibility: { reason: "error", http: 403, message: "IP not allowed" } });
    expect((await fake(() => ({ status: 403, body: { message: "Forbidden" } })).gw.probe(MID, 1_000_000)).eligibility).toEqual({ reason: "error", http: 403, message: "Forbidden" });
    const reports: unknown[] = [];
    const calls: string[] = [];
    const fetchImpl = (async (url: string) => {
      calls.push(url);
      if (url.endsWith("/oauth/token")) return new Response(JSON.stringify({ access_token: "eyJhbGciOiJ.jwt1.sig" }), { status: 200 });
      return new Response(JSON.stringify({ successful: false, error: { code: 1099, message: "merchant inactive" } }), { status: 403 });
    }) as unknown as typeof fetch;
    const gw = new TorobPayGateway({ fetchImpl, report: (stage, d) => reports.push({ stage, ...d }) });
    expect(await gw.request(req())).toEqual({ ok: false, code: 1099 });
    expect(reports).toEqual([{ stage: "request", http: 403, code: 1099, message: "merchant inactive" }]);
    expect(JSON.stringify(reports)).not.toContain(CRED.clientSecret);
  });
});
