// D-DOMAINS (nameservers): a LOOPBACK-ONLY fake of the PowerDNS API paths the API adapter uses, so the panel's "nameservers" way runs in
// the browser without a DNS server. Test-only; it serves no DNS. It accepts ONE fixed test API key.
//
//   POST   /api/v1/servers/localhost/zones          -> 201 (409 when the zone exists); NS and SOA are added like PowerDNS does
//   GET    /api/v1/servers/localhost/zones/<zone>.  -> 200 the zone, 404 when there is none
//   DELETE /api/v1/servers/localhost/zones/<zone>.  -> 204, 404 when there is none
//   GET    /health
//
// Usage: node fake-pdns.mjs <port> <apiKey>
import { createServer } from "node:http";

const [port, apiKey] = process.argv.slice(2);
if (!port || !apiKey) throw new Error("usage: fake-pdns.mjs <port> <apiKey>");

const zones = new Map();
const send = (res, status, body) => {
  console.error(`[fake-pdns] ${res.req.method} ${res.req.url} -> ${status}`);
  res.writeHead(status, { "content-type": "application/json" });
  res.end(body === undefined ? undefined : JSON.stringify(body));
};

createServer((req, res) => {
  if (req.url === "/health") return send(res, 200, { ok: true });
  if (req.headers["x-api-key"] !== apiKey) return send(res, 401, { error: "Unauthorized" });
  const m = /^\/api\/v1\/servers\/localhost\/zones(?:\/([^/]+))?$/.exec(req.url ?? "");
  if (!m) return send(res, 404, { error: "Not Found" });
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    const id = m[1] ? decodeURIComponent(m[1]) : null;
    if (req.method === "POST" && !id) {
      const z = JSON.parse(raw);
      if (zones.has(z.name)) return send(res, 409, { error: "Conflict" });
      const rrsets = [...z.rrsets, { name: z.name, type: "NS", records: z.nameservers.map((content) => ({ content })) }, { name: z.name, type: "SOA", records: [{ content: "x" }] }];
      zones.set(z.name, { ...z, rrsets });
      return send(res, 201, zones.get(z.name));
    }
    if (id && req.method === "GET") return zones.has(id) ? send(res, 200, zones.get(id)) : send(res, 404, { error: "Not Found" });
    if (id && req.method === "DELETE") return zones.delete(id) ? send(res, 204) : send(res, 404, { error: "Not Found" });
    send(res, 405, { error: "Method Not Allowed" });
  });
}).listen(Number(port), "127.0.0.1", () => console.error(`[fake-pdns] listening on 127.0.0.1:${port}`));
