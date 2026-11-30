import { z } from "zod";

/**
 * A merchant's own domain (D-DOMAINS, decided 2026-11-30: eNamad and online gateways are activated on the merchant's own domain).
 * The store keeps its platform subdomain; a VERIFIED custom domain becomes the store's canonical address (the subdomain redirects to it).
 *
 * Verification has two parts, both checked by the platform in DNS:
 *  - ownership: a TXT record `_storebuilder.<host>` = `storebuilder-verify=<token>` (the token is per store and per domain)
 *  - routing: the host resolves to the platform's server (a CNAME to the store's subdomain, or an A record with the server's IP)
 * Only then does the edge accept the host and obtain a certificate for it (on-demand TLS asks the API first).
 */

/** One custom domain per store (a second needs the first removed). */
export const MAX_CUSTOM_DOMAINS_PER_STORE = 1;
/** An UNVERIFIED claim older than this no longer blocks anyone else from adding the same host (no squatting on someone else's domain). */
export const UNVERIFIED_CLAIM_HOURS = 72;
export const VERIFY_RECORD_LABEL = "_storebuilder";
export const verifyRecordName = (host: string) => `${VERIFY_RECORD_LABEL}.${host}`;
export const verifyRecordValue = (token: string) => `storebuilder-verify=${token}`;

export type CustomHostRejection = "invalid" | "ip" | "platform";

const LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;
const TLD = /^(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/;

/**
 * Normalises what a merchant typed (with or without https://, a path or a trailing dot, upper case, Persian letters) to a bare ASCII host,
 * or says why it cannot be a store's domain. Internationalised names are converted to their punycode (xn--) form.
 */
export function normalizeCustomHost(input: string, rootDomain: string): { ok: true; host: string } | { ok: false; reason: CustomHostRejection } {
  let raw = input.trim().toLowerCase();
  if (!raw || raw.length > 300) return { ok: false, reason: "invalid" };
  raw = raw.replace(/^[a-z][a-z0-9+.-]*:\/\//, "");
  if (/[\s/?#@\\]/.test(raw.replace(/[/?#].*$/, ""))) return { ok: false, reason: "invalid" };
  raw = raw.replace(/[/?#].*$/, "").replace(/\.$/, "");
  if (raw.includes(":")) return { ok: false, reason: raw.startsWith("[") || /^[0-9a-f:]+$/.test(raw) ? "ip" : "invalid" };
  let host: string;
  try {
    host = new URL(`http://${raw}`).hostname;
  } catch {
    return { ok: false, reason: "invalid" };
  }
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return { ok: false, reason: "ip" };
  if (host.length > 253) return { ok: false, reason: "invalid" };
  const labels = host.split(".");
  if (labels.length < 2 || !labels.every((l) => LABEL.test(l)) || !TLD.test(labels[labels.length - 1]!)) return { ok: false, reason: "invalid" };
  const root = rootDomain.toLowerCase().replace(/:\d+$/, "");
  if (host === root || host.endsWith(`.${root}`) || host === "localhost" || host.endsWith(".localhost")) return { ok: false, reason: "platform" };
  return { ok: true, host };
}

/**
 * The name to look up as a custom domain for a raw Host (already normalised: lower case, no trailing dot), or null: a well-formed domain
 * outside the platform's own domain, with no port, or with the root domain's own port (development and E2E run on one).
 */
export function customLookupName(host: string, rootDomain: string): string | null {
  const rootPort = /:(\d+)$/.exec(rootDomain)?.[1];
  const bare = rootPort && host.endsWith(`:${rootPort}`) ? host.slice(0, -(rootPort.length + 1)) : host;
  const n = normalizeCustomHost(bare, rootDomain);
  return n.ok && n.host === bare ? bare : null;
}

export const CUSTOM_HOST_MESSAGES: Record<CustomHostRejection, string> = {
  invalid: "نام دامنه معتبر نیست؛ مثلاً shop.example.ir یا example.ir بنویسید.",
  ip: "نشانی IP دامنه نیست؛ نام دامنه را بنویسید.",
  platform: "این نشانی متعلق به خود پلتفرم است؛ دامنه‌ی خودتان را بنویسید.",
};

export const addCustomDomainSchema = z.object({ host: z.string().max(300) }).strict();

/** Why the last DNS check did not activate the domain (null = it passed). */
export const DOMAIN_CHECK_PROBLEMS = ["txt_missing", "not_pointing", "dns_error"] as const;
export type DomainCheckProblem = (typeof DOMAIN_CHECK_PROBLEMS)[number];
export const DOMAIN_CHECK_MESSAGES: Record<DomainCheckProblem, string> = {
  txt_missing: "رکورد TXT تأیید مالکیت پیدا نشد. اگر تازه آن را ثبت کرده‌اید، چند دقیقه تا چند ساعت طول می‌کشد تا در DNS دیده شود.",
  not_pointing: "مالکیت تأیید شد، ولی دامنه هنوز به سرور ما اشاره نمی‌کند. رکورد CNAME (یا A) را طبق راهنما ثبت کنید.",
  dns_error: "پاسخ DNS این دامنه دریافت نشد؛ کمی بعد دوباره بررسی کنید.",
};
