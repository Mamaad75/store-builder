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
