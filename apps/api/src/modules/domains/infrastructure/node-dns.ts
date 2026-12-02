import { Resolver } from "node:dns/promises";
import type { DnsResolver } from "../application/ports.js";

const NO_RECORD = new Set(["ENODATA", "ENOTFOUND", "NXDOMAIN", "ENONAME"]);

/**
 * DNS through the system resolver (or DNS_SERVERS, comma separated), with a short timeout and two tries: a merchant's check must answer
 * within seconds. "No such record" is an empty answer; anything else (timeout, refused) is thrown and shown as a DNS error.
 */
export function createNodeDnsResolver(servers?: string[]): DnsResolver {
  const r = new Resolver({ timeout: 3000, tries: 2 });
  if (servers?.length) r.setServers(servers);
  const empty = (e: unknown) => {
    if (NO_RECORD.has((e as { code?: string }).code ?? "")) return [];
    throw e;
  };
  return {
    txt: (name) => r.resolveTxt(name).then((rows) => rows.map((parts) => parts.join("")), empty),
    ipv4: (name) => r.resolve4(name).catch(empty),
    ns: (name) => r.resolveNs(name).then((rows) => rows.map((n) => n.toLowerCase().replace(/\.$/, "")), empty),
    mx: (name) => r.resolveMx(name).catch(empty),
  };
}
