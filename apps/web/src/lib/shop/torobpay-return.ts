/** Where Torob Pay sends the buyer back: a form POST (transactionId, state OK|FAILED, amount). */
export const TOROBPAY_RETURN_PATH = "/checkout/payment/return/torobpay";
const MAX_FORM_BYTES = 4096;

/**
 * The query of the GET page a Torob Pay return POST is redirected to: only transactionId (our 24-hex attempt id) and state OK|FAILED,
 * and only when both are well-formed; anything else (another body type, an oversized or malformed form) gives an empty query, which the
 * page shows as an invalid return. Nothing else in the form is used or trusted: the server verifies the payment itself.
 */
export function torobPayReturnQuery(contentType: string | null, body: string): URLSearchParams {
  const out = new URLSearchParams();
  if (!/^application\/x-www-form-urlencoded\b/i.test(contentType ?? "") || body.length > MAX_FORM_BYTES) return out;
  const form = new URLSearchParams(body);
  const id = form.get("transactionId") ?? "";
  const state = form.get("state") ?? "";
  if (/^[0-9a-f]{24}$/.test(id) && (state === "OK" || state === "FAILED")) {
    out.set("transactionId", id);
    out.set("state", state);
  }
  return out;
}
export const TOROBPAY_MAX_FORM_BYTES = MAX_FORM_BYTES;
