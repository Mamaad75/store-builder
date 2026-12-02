import type { DnsHosting, ZoneRecord } from "../application/ports.js";

/**
 * Our authoritative DNS through the PowerDNS HTTP API (v1). The API listens on the internal network only (never published) and is
 * protected by its key; the key never appears in a log or an error. Zones are "Native" (no AXFR replication: a second server later
 * reads the same backend or gets its own copy through this adapter).
 */
export function createPowerDnsHosting(o: { apiUrl: string; apiKey: string; nameservers: readonly string[]; timeoutMs?: number; fetch?: typeof fetch }): DnsHosting {
  const f = o.fetch ?? fetch;
  const base = `${o.apiUrl.replace(/\/$/, "")}/api/v1/servers/localhost/zones`;
  const fq = (name: string) => `${name.replace(/\.$/, "")}.`;
  const call = async (method: string, path: string, body?: unknown): Promise<Response> => {
    try {
      return await f(`${base}${path}`, {
        method,
        headers: { "X-API-Key": o.apiKey, ...(body ? { "content-type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(o.timeoutMs ?? 5000),
      });
    } catch (e) {
      throw new Error(`PowerDNS ${method} ${path} failed: ${(e as Error).name}`);
    }
  };
  const fail = async (r: Response, what: string): Promise<never> => {
    const text = (await r.text().catch(() => "")).slice(0, 200);
    throw new Error(`PowerDNS ${what}: HTTP ${r.status} ${text}`);
  };
  /**
   * A TXT value in zone-file form: character-strings of at most 255 bytes, each quoted; `"` and `\` escaped, any byte outside printable
   * ASCII written as \DDD (so a long SPF or DKIM value and non-ASCII text both survive exactly).
   */
  const txt = (value: string) => {
    const bytes = Buffer.from(value, "utf8");
    const chunks: string[] = [];
    for (let i = 0; i === 0 || i < bytes.length; i += 255) {
      let s = "";
      for (const b of bytes.subarray(i, i + 255)) {
        if (b === 0x22 || b === 0x5c) s += `\\${String.fromCharCode(b)}`;
        else if (b >= 0x20 && b <= 0x7e) s += String.fromCharCode(b);
        else s += `\\${String(b).padStart(3, "0")}`;
      }
      chunks.push(`"${s}"`);
    }
    return chunks.join(" ");
  };
  const content = (r: ZoneRecord, v: string) => (r.type === "TXT" ? txt(v) : r.type === "MX" ? v.replace(/\.?$/, ".") : v);

  async function deleteZone(domain: string): Promise<void> {
    const r = await call("DELETE", `/${fq(domain)}`);
    // 404 (or 422 on older versions): there is no such zone, which is what was asked
    if (r.ok || r.status === 404 || r.status === 422) return;
    await fail(r, "delete zone");
  }

  return {
    nameservers: o.nameservers,
    deleteZone,
    async putZone(domain, records) {
      const zone = fq(domain);
      const body = {
        name: zone,
        kind: "Native",
        soa_edit_api: "DEFAULT",
        nameservers: o.nameservers.map(fq),
        rrsets: records.map((r) => ({
          name: r.name === "@" ? zone : `${r.name}.${zone}`,
          type: r.type,
          ttl: r.ttl,
          records: r.values.map((v) => ({ content: content(r, v), disabled: false })),
        })),
      };
      let res = await call("POST", "", body);
      if (res.status === 409) {
        await deleteZone(domain);
        res = await call("POST", "", body);
      }
      if (!res.ok) await fail(res, "create zone");
    },
    async readZone(domain) {
      const r = await call("GET", `/${fq(domain)}`);
      if (r.status === 404 || r.status === 422) return null;
      if (!r.ok) await fail(r, "read zone");
      const zone = fq(domain);
      const json = (await r.json()) as { rrsets?: { name: string; type: string; records: { content: string; disabled?: boolean }[] }[] };
      const out: { name: string; type: string; content: string }[] = [];
      for (const set of json.rrsets ?? []) {
        if (set.type === "SOA" || set.type === "NS") continue;
        const name = set.name === zone ? "@" : set.name.slice(0, -(zone.length + 1));
        for (const rec of set.records) if (!rec.disabled) out.push({ name, type: set.type, content: rec.content });
      }
      return out.sort((a, b) => a.name.localeCompare(b.name) || a.type.localeCompare(b.type) || a.content.localeCompare(b.content));
    },
  };
}
