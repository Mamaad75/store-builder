import { verifyRecordValue, type DomainCheckProblem } from "@store-builder/shared/modules/domains/custom-domain";

/**
 * The verdict of one DNS check (pure): ownership first (one of the TXT strings is exactly our value for this store's token), then routing
 * (the host resolves to at least one address our own root domain resolves to: a CNAME to the store's subdomain or an A record to our IP).
 */
export function evaluateDomainCheck(o: { token: string; txt: string[]; hostIps: string[]; platformIps: string[] }): DomainCheckProblem | null {
  if (!o.txt.some((t) => t.trim() === verifyRecordValue(o.token))) return "txt_missing";
  if (o.hostIps.length === 0 || !o.hostIps.some((ip) => o.platformIps.includes(ip))) return "not_pointing";
  return null;
}

/**
 * The verdict for a domain on our nameservers (pure): the delegation itself proves ownership (only the domain's holder can change its
 * nameservers at the registry), and our zone routes it. Every nameserver the domain now has must be one of ours: a mix (one of ours plus
 * the old provider) would answer differently from query to query.
 */
export function evaluateNameserverCheck(o: { ns: string[]; ours: readonly string[] }): DomainCheckProblem | null {
  const ours = new Set(o.ours.map((n) => n.toLowerCase().replace(/\.$/, "")));
  if (o.ns.length === 0 || !o.ns.every((n) => ours.has(n.toLowerCase().replace(/\.$/, "")))) return "ns_missing";
  return null;
}
