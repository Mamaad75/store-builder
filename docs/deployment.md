# Deployment notes

> **Paths (migration of 2026-11-19, `docs/migration-plan.md`):** `src/modules/*`, `src/lib/storage`, `src/lib/db.ts`, `src/test/*`, `prisma/` and `scripts/` mentioned below now live in `apps/api/…`; pure template, SEO, text and helper code lives in `packages/shared/src/…`; Server Actions, pages and components stay in `apps/web/src/…`. Names and behaviour are unchanged.

## Reverse proxy and client IP (rate limiting)

Login and registration rate limits use the client IP. A client can send any `X-Forwarded-For`
(XFF) value it likes, so the application **never trusts forwarding headers by default**.

| Variable | Default | Meaning |
|---|---|---|
| `TRUST_PROXY_HEADERS` | `false` | If not exactly `true`, all requests share one `unknown` IP bucket (the per-email limit still protects accounts, but one noisy client can exhaust the shared IP budget). |
| `TRUSTED_PROXY_HOPS` | `1` | Number of trusted proxies in front of the app. |
| `EDGE_TRUSTED_PROXIES` (Caddy) | `127.0.0.1/32` | Only with a CDN proxy (e.g. ArvanCloud) in front of Caddy: the CDN's IP ranges, space separated. Caddy then takes the client address the CDN appended to XFF (right to left, `trusted_proxies_strict`) and still sends the app a single replaced XFF value, so `TRUSTED_PROXY_HOPS` stays `1`. |
| `CUSTOM_DOMAIN_ORIGIN_IPS` (API) | empty | Only with a CDN in front of the root domain: this server's public IPv4 addresses. Merchants' own domains must point straight at them (A record, no CNAME through the CDN); the DNS check compares against them. |
| `DNS_HOSTING_API_URL`, `DNS_HOSTING_API_KEY`, `DNS_HOSTING_NAMESERVERS` (API) | empty | All three or none. Our nameservers for merchants' domains: the PowerDNS API base URL (internal network), its key (24+ characters, never logged), and the nameserver names merchants enter at the registrar (at least two, comma separated). None = only the records method is offered. |
| `TLS_ISSUER` (test server Caddy) | `internal` | `internal` = Caddy's own CA (sslip.io); `acme` = Let's Encrypt per name on demand, for a DNS-only domain without a DNS-01 wildcard. The API's `/api/internal/tls/ask` then approves the root, `www`, `media`, existing store subdomains and verified custom domains. |

How the IP is chosen: XFF is read **from the right**. Each trusted proxy appends the address it
received the connection from, so with `N` trusted proxies the real client is the `N`-th entry
from the end. Anything to the left is client-controlled and ignored. Values that are not valid IP
addresses fall back to `unknown`. This is covered by unit tests and an E2E test that rotates a
spoofed left-hand entry.

Requirements before setting `TRUST_PROXY_HEADERS=true`:

1. **The app must not be reachable except through the proxy** (firewall / private network /
   security group). Otherwise a client can connect directly and send a forged header, which would
   be taken at face value.
2. The proxy must **append** the connecting address to XFF (or overwrite the header). Do not
   configure it to pass the client's header through unchanged.
3. `TRUSTED_PROXY_HOPS` must equal the number of proxies you control in the chain
   (e.g. CDN + load balancer = `2`). Too small a value would pick a proxy's address; too large a
   value falls back to `unknown` when the chain is shorter than expected.

Examples (conceptual; verify against your proxy's documentation):

- **nginx**: `proxy_set_header X-Forwarded-For $remote_addr;` (overwrites; hops = 1) or
  `$proxy_add_x_forwarded_for` (appends; hops = 1).
- **Caddy**: `reverse_proxy` appends the client address by default; set `trusted_proxies` only for
  upstream proxies you control.
- **Platform hosts (e.g. Vercel, Cloudflare)**: they set/overwrite the header themselves, but still
  check what a CDN in front adds and set `TRUSTED_PROXY_HOPS` accordingly.

Also required in production: HTTPS only (the API names the session cookie `__Host-sb_session` and marks it `Secure` when `APP_PROTOCOL=https`), `AUTH_SECRET` (for the API service) generated with `openssl rand -base64 32`
only when the app is behind a proxy that sets the correct `Host`.

## Rate-limit table cleanup

(`pnpm db:cleanup` also deletes expired or used password-reset tokens.)

`RateLimitBucket` rows are fixed windows: an expired row is already harmless for correctness
(the next hit resets it), so cleanup only bounds table size. Strategy:

1. **Opportunistic, bounded:** the limiter deletes rows that expired more than 1 hour ago, at most
   once per 5 minutes per process, in batches of 1000 (`FOR UPDATE SKIP LOCKED`, so concurrent
   instances never block each other or live traffic).
2. **Scheduled job (recommended in production):** run `pnpm db:cleanup` from cron or your
   platform scheduler (e.g. every 15 minutes). It drains up to 1000 batches per run. Alternatively
   use `pg_cron` with the same `DELETE`.
3. Growth is bounded by traffic: keys are hashed per IP/email and only created by requests that
   passed Zod validation (login/registration) and are removed an hour after their window ends.

If you switch to a Redis backend, key expiry (`EXPIRE`) replaces this job.

## Object storage (phase 7)

| Variable | Notes |
|---|---|
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_FORCE_PATH_STYLE` | S3-compatible server (MinIO in development). |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Server-only, **write** access. Never sent to the browser, never logged. Use a key restricted to this one bucket. |
| `S3_PUBLIC_BASE_URL` | Public base URL for reading objects (`<base>/<key>`). The only place a host/bucket appears; stored data holds relative keys. |

The bucket policy must allow **anonymous `s3:GetObject` on objects only**: no `ListBucket`, no anonymous write or delete. Anyone who has an image URL can read that image, so the bucket must never hold private files. Run `pnpm media:cleanup` periodically (see `docs/media.md`); **scheduling it is a mandatory phase 14 release requirement** (non-zero exit detection, alerts, verified recovery, staging test before production: `docs/roadmap.md` "Mandatory for phase 14", D10-13). Nothing in this repository provisions storage or touches an external account.

## Production stack (phase 13)

`docker-compose.prod.yml` (Caddy → app → PostgreSQL, one-shot `migrate`, `scheduler`) is documented in `docs/runbook.md`; the controls are in `docs/security.md`.
The client-IP contract above is implemented by `docker/caddy/Caddyfile`: Caddy **replaces** `X-Forwarded-For` with the connecting address and strips the other
forwarding headers, and the application runs with `TRUST_PROXY_HEADERS=true`, `TRUSTED_PROXY_HOPS=1`. The server refuses to start in production when this
is not configured (`src/lib/server-env.ts`). `pnpm db:cleanup` (rate-limit buckets and expired reset tokens) and `pnpm media:cleanup` are run by the scheduler service.

