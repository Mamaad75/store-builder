/**
 * Torob's request token (Torob-Sync torob_api_token_guide.md): every request to a shop's product API carries a JWT in `X-Torob-Token`,
 * signed by Torob's private key with EdDSA (Ed25519). It is valid only when the signature checks out with Torob's PUBLIC key, the time is
 * between `nbf` and `exp`, and `aud` is exactly the host the request was sent to, so a token made for another shop is useless here.
 */
export const TOROB_PUBLIC_KEY_PEM = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAt6Mu4T0pBORY11W+QeM35UsmLO3vsf+6yKpFDEImFk0=
-----END PUBLIC KEY-----`;

/** Seconds of clock difference tolerated on exp / nbf (Torob asks for a synchronised clock; a little drift must not break the feed). */
export const CLOCK_SKEW_SECONDS = 60;

export type TokenProblem = "missing" | "malformed" | "algorithm" | "signature" | "expired" | "not_yet_valid" | "audience";

/** Checks an Ed25519 signature over the token's "<header>.<payload>" (infrastructure: node:crypto with Torob's public key). */
export type SignatureCheck = (signingInput: string, signature: Uint8Array) => boolean;

const b64url = (s: string) => Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64");
const json = (s: string): Record<string, unknown> | null => {
  try {
    const v = JSON.parse(b64url(s).toString("utf8")) as unknown;
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

/**
 * Checks a Torob token. `audiences`: every host this store answers on (its subdomain and its verified custom domain, with the port when
 * the platform runs on one). Returns null when valid, else why not (never thrown: the caller answers 401).
 */
export function verifyTorobToken(token: string | undefined, o: { audiences: readonly string[]; nowSeconds: number; signatureValid: SignatureCheck }): TokenProblem | null {
  if (!token) return "missing";
  if (token.length > 4096) return "malformed";
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some((p) => !/^[A-Za-z0-9_-]+$/.test(p))) return "malformed";
  const [h, p, s] = parts as [string, string, string];
  const header = json(h);
  const payload = json(p);
  if (!header || !payload) return "malformed";
  if (header.alg !== "EdDSA") return "algorithm"; // never "none", never an HMAC with the public key as the secret
  const signature = b64url(s);
  if (signature.length !== 64) return "signature";
  let ok = false;
  try {
    ok = o.signatureValid(`${h}.${p}`, signature);
  } catch {
    ok = false;
  }
  if (!ok) return "signature";
  const exp = payload.exp;
  const nbf = payload.nbf;
  if (typeof exp !== "number" || o.nowSeconds > exp + CLOCK_SKEW_SECONDS) return "expired";
  if (nbf !== undefined && (typeof nbf !== "number" || o.nowSeconds < nbf - CLOCK_SKEW_SECONDS)) return "not_yet_valid";
  const aud = payload.aud;
  const auds = Array.isArray(aud) ? aud : [aud];
  if (!auds.some((a) => typeof a === "string" && o.audiences.includes(a.toLowerCase()))) return "audience";
  return null;
}
