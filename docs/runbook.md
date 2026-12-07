# Operations runbook (phase 13)

Written and tested against the **CI smoke stack** (`scripts/ci-container-smoke.sh`). Nothing here has been run on a real server: the real
deployment is phase 14 and starts only after your explicit approval and the purchasing checklist. Commands assume the repository checkout
on the server, `.env.production` filled in (mode 600, never committed) and Docker Compose v2.

```bash
DC="docker compose -f docker-compose.prod.yml --env-file .env.production"
```

## Stack
`caddy` (TLS edge, only published ports 80/443) → `app` (Next.js standalone, port 3000 on the edge network) → `api` (NestJS, port 4000, internal network only: sign-in, sessions) → `postgres` (internal network only). `app` starts only when `api` is healthy.
`migrate` is a one-shot job (`prisma migrate deploy` + idempotent theme seed) that must finish before `app` and `worker` start (`worker` also waits for a healthy `valkey`; phase 2.2, docs/async.md). `worker` runs
the media cleanup every 30 min and the db cleanup every 15 min (the same scripts as `pnpm media:cleanup` / `pnpm db:cleanup`, started through `tsx`
directly). Object storage is external (`S3_*`).
`/api/ready` results are shared for 5 s per app process (concurrent requests share one probe), so a dependency coming back or going away shows
up within 5 s; it is public, and this keeps request volume from driving database queries and billed object-store LIST calls.

## Deploy / update
1. `git fetch && git checkout <release commit>` (a commit whose CI run is green, including the container job).
2. Take a backup first (below). `$DC build`.
3. `$DC up -d`. Compose reruns `migrate` (a no-op when nothing is pending), then recreates `app`/`worker` whose image changed.
4. Verify: `curl -fsS https://<root>/api/ready` → `{"status":"ready",…}` (the web app's readiness); D-19: `$DC logs api | grep api.listening`
   MUST show `"environment":"production"` (the API's own `/api/ready` on port 4000 reports it too); anything else is a mislabelled
   deployment, stop and fix the compose file; `$DC ps` shows `api`, `app`, `postgres` healthy; `$DC logs --since 5m app scheduler | grep '"level":"error"'` is empty.

Migrations are forward-only. A migration that cannot be undone by the application version before it must say so in its pull request; take the backup immediately before.

## Roll back the application
`git checkout <previous release>`, `$DC build`, `$DC up -d`. This is safe when the newer release added **no migration**, or only additive ones (new tables/columns the old code ignores).
If a destructive migration shipped, roll back by **restoring the pre-deploy backup** (below) and the previous code together; data written since is lost, so decide with the backup's timestamp in hand.

## Backups
```bash
BACKUP_MODE=compose COMPOSE_ARGS="-f docker-compose.prod.yml --env-file .env.production" BACKUP_DIR=/var/backups/storebuilder bash scripts/backup.sh
```
Runs `pg_dump -Fc` **inside the postgres container** (matching server version), proves the dump is readable (`pg_restore --list`), writes `<file>.sha256`, deletes dumps older than `RETENTION_DAYS` (14) and logs JSON lines (`backup.created` / `backup.failed`). A failed or unreadable dump leaves no file and exits 1.
* **Off-server copy is mandatory** and not done by the script: set `BACKUP_AFTER_HOOK=/path/to/executable` (called with the dump path; a non-zero exit fails the backup). The destination, schedule and credentials are phase 14 decisions.
* The database holds everything except **images**: those are objects in the S3 bucket. Back them up with the provider's versioning/replication or an `mc mirror`/`rclone sync` of the bucket. A restored database references image keys; without the objects those images are gone.
* Schedule the backup like any other job (cron/systemd timer) and alert on a non-zero exit or a missing file older than 26 h.

## Restore drill (do it before launch and every quarter)
Restore into a **new** database first and inspect it; never into the live one.
```bash
BACKUP_MODE=compose COMPOSE_ARGS="-f docker-compose.prod.yml --env-file .env.production" RESTORE_DB=restore_drill bash scripts/restore.sh /var/backups/storebuilder/storebuilder-<stamp>.dump
```
The target name must be a plain identifier (letters, digits, underscore). It verifies the checksum, refuses an existing database unless `RESTORE_REPLACE=yes`, restores with `--exit-on-error` and prints `restore.done` with the user/store/version counts, which you compare with production. Then `DROP DATABASE restore_drill`.
**Disaster recovery** (live database lost): bring up `postgres` alone, restore into the real database name (`RESTORE_DB=<POSTGRES_DB>`, `RESTORE_REPLACE=yes` if it exists), then `$DC up -d` (migrate verifies the schema). Record the time it took: that is the real recovery time.
The same flow runs automatically in CI against the smoke stack (counts compared with the live smoke database).

## Scheduler and the media-cleanup gate
The maintenance jobs are triggered by BullMQ Job Schedulers stored in Valkey (phase 2.2b; global concurrency 1, so no run overlaps another, even with several workers). `$DC logs worker` shows one JSON line per run: `job.start`, then `job.finish` (info) or `job.failed` (**error**, with `exitCode`, `class`: `failed_items` = exit 2, `crashed`, `timeout`, and `consecutiveFailures`). A failed run is simply retried at the next interval; a failed item stays in the database and is retried too.
Each job runs in its own process group: a `timeout` kills the whole job tree (no orphaned job can keep running into the next run), and stopping the container sends SIGTERM to every running job (`init: true` forwards signals and reaps processes).
Health: `$DC exec worker pnpm worker:health` (exit 1 when a job has not **succeeded** for 3 intervals; compose uses it as the container health check). Manual run: `$DC run --rm --no-deps worker pnpm media:cleanup`. Valkey down = no job runs, so the same health check turns unhealthy; events are not lost (they wait in the `OutboxEvent` table).
This covers items 1 and 2 of the phase 14 gate (D10-13) mechanically. **Still phase 14:** shipping the `job.failed` / `worker.unhealthy` / `media.*_failed` lines to a log pipeline with an alert, proving recovery of an injected failure in staging, and testing the scheduled job in staging before production.

## Alerts (Bale, D14-3)
* **Set up:** create a bot with `@botfather` in Bale, put `BALE_BOT_TOKEN` and `BALE_CHAT_ID` (the chat or group that receives alerts) into `.env.production`, `$DC up -d worker`, then prove the channel: `$DC run --rm --no-deps worker pnpm alert:test` (exit 0 only when Bale accepted the message).
* **What alerts today:** every failed scheduled run (`job.failed`, with job, exit code, class and failure streak) and the first success after failures (`job.recovered`), an outbox event stuck after 10 publish attempts (`outbox.stuck`) and an event whose consumer used up all attempts (`event.dead`), from the worker; a failed backup through `BACKUP_FAILURE_HOOK=scripts/notify-bale.sh` (host side, needs `curl` and the same two variables in the host environment of the backup cron job).
* **Not yet alerting:** a worker that is down altogether, `scanTruncated` on consecutive runs and readiness failures: add an external uptime monitor on `https://<root>/api/ready` and keep the container health check; these remain items of the phase 14 monitoring checklist.
* Both variables empty = alerts off (the scheduler logs `alert.disabled`); half or malformed values stop the scheduler at start (`startup.refused`, names only). The token is part of the request URL, so no URL is ever logged; a failed delivery is one `alert.failed` line and never fails the job.

## Secrets
Live only in `.env.production` on the server (mode 600) and in the provider consoles. Never in git, CI, chat or the image (the build context excludes `.env*`; a CI step greps all container logs for the generated secrets).
* **AUTH_SECRET** (read by the `api` service only) rotation signs everyone out (all session tokens become invalid): `openssl rand -base64 32`, edit `.env.production`, `$DC up -d api`.
* **POSTGRES_PASSWORD**: `ALTER USER … PASSWORD …` in the container, then update `.env.production` and `$DC up -d`.
* **S3 keys**: create the new key pair at the provider, update `.env.production`, `$DC up -d app scheduler`, check `/api/ready` (it lists the bucket with the new key), revoke the old key.
* A suspected leak: rotate first, investigate second.

## Suspending a store (ADR 0003)
Normal path: `/platform/stores` → «تعلیق» (reason, message to the merchant, internal note) → «رفع تعلیق» with a note. Effective on the
next request (no cache). Emergency without the web UI (database access only), in ONE transaction, then record it in the incident log:
`BEGIN; INSERT INTO "StoreSuspension" ("id","storeId","reason","publicMessage","internalNote","merchantStatusAtStart") SELECT
'manual-' || md5(random()::text), "id", 'SECURITY_INCIDENT', '<message>', '<note>', "status" FROM "Store" WHERE "id" = '<storeId>';
UPDATE "Store" SET "suspendedAt" = now() WHERE "id" = '<storeId>'; COMMIT;` (restore through the UI afterwards). Suspension does not
remove public images (content takedown is a separate procedure).

## Pilot access (MVP item 2)

* **Registration is invite-only by default.** The first super admin: `$DC exec worker node_modules/.bin/tsx scripts/platform-admin.ts invite
  "first admin"` prints a single-use sign-up link (7 days); register with it, then `... platform-admin.ts grant <username>`. Afterwards issue
  merchant invitations on `/platform/access` (each code is shown once; send it to the merchant directly). Opening registration to everyone
  is the switch on the same page (audited).
* **Account recovery (a merchant cannot sign in):** verify the owner's identity OUTSIDE the application first (call the phone number on
  record, or in person). Then `/platform/access` → find the username → reason + attestation + your own password → give the 24 h link only
  to the verified owner, over the channel you verified. The old password stops working and every session ends at once; the owner sees a
  notice on the dashboard for 30 days. Platform admin accounts are not recoverable this way (use the server command and `grant`).
* Every invitation, revocation, recovery and failed password re-entry is in the audit log (`platform.invite_*`, `platform.account_recovered`,
  `security.reauth_failed`, `account.recovery_completed`).

## Pilot limits and stopping the pilot (ADR 0005 §18 P-3, P-6)

**Limits** (`/platform/settings` → «محدودیت‌های دوره‌ی آزمایشی»; audited as `platform.settings_updated`):
* **Per-order cap:** 50,000,000 toman by default (owner, 2026-12-07; D-PILOT-CAP). An order above it is refused on the server before any
  stock is held, for every payment method. The shopper sees a fixed message.
* **Store cap:** 10 stores on the whole platform by default. Creating one more is refused until a super admin raises the number. The
  platform's own test stores count too.
* An empty field means no limit. Changes apply to the next order or store; nothing needs a restart. Every change is audited with the value
  before and after.

**Stop the pilot.** Use the smallest step that is enough, and record every step in the incident log and the pilot register.
1. **One store:** suspend it (section "Suspending a store"). New orders and payments stop there at once. Its shoppers keep access to
   their existing orders (ADR 0003 D1).
2. **All online payments:** `/platform/settings` → payment gateway: switch Zarinpal and Aghaye Pardakht off. Orders already paid are
   not affected; open payment sessions fail at the gateway step.
3. **All new orders (every method and every amount, free orders included):** switch «توقف همه‌ی سفارش‌های تازه» on in the same section
   (`newOrdersPaused`). Shoppers see a fixed "temporarily unavailable" message; existing orders, payments of existing orders and the
   merchants' panels keep working. This is the fastest platform-wide stop. (Lowering the per-order cap is NOT a stop: orders at or
   below it, free ones included, still go through.)
4. **New merchants:** registration stays invite-only. Revoke every unused invitation in `/platform/access`, and lower the store cap to
   the current number of stores.
5. **Tell the merchants** directly (phone), using the channel recorded in the pilot register, and say what happens to their open orders.
   Cash on delivery and card-to-card orders already placed are fulfilled or cancelled by the merchant as usual.
6. **Restart:** undo the steps in reverse order, after the cause is fixed and recorded.

**Pilot register.** Who is in the pilot is kept OUTSIDE this repository: names and phone numbers are personal data. Use the template in
`docs/production/pilot-register-template.md`, and keep the filled copy with the owner.

## Custom domains (D-DOMAINS)

**Two ways to connect** (decided 2026-12-02). When the platform hosts DNS (`DNS_HOSTING_*` set), the panel offers both and suggests the first:
* **Nameservers (simple):** for a registered domain only (`example.ir`, not `shop.example.ir`).
  1. The merchant enters the domain. The API reads the domain's current mail records (MX, the A records of mail servers inside the domain, the apex TXT such as SPF, and `_dmarc`), then claims the domain, then creates the zone on our PowerDNS: the apex and `www` as A records to our server, plus the copied records. A zone is written only after the claim succeeded, so a store can never touch another store's zone. If the zone cannot be created, the claim is taken back (HTTP 503).
  2. The merchant sets the domain's nameservers at the registrar (nic.ir) to ours (`DNS_HOSTING_NAMESERVERS`), with the glue IP fields empty.
  3. The `domains-check` worker job (every 5 minutes; «بررسی رکوردها» checks at once) activates the domain once **every** nameserver of the domain is ours: the delegation is the proof of ownership (`ns_missing` until then).
  4. `www.<domain>` is served too (certificate and routing) and redirects (301) to the domain.
  5. Removing the domain deletes its zone. A merchant who does not switch the nameservers back loses the domain's DNS, email included; the panel says so before removing.
  6. **Dangling delegation:** a domain whose nameservers already point at us when it is added (its last store removed it, or the store was deleted, and nobody switched them back) would pass the check at once for anyone. It is refused unless the adding store is the one that held it last (from the `domain.custom_removed` audit); any other case goes to support, who check ownership at the registrar first.
* **Records (advanced):** the merchant keeps their DNS:

**What a merchant does with records** (`/dashboard/stores/<id>/domain`):
1. Enter the domain.
2. Add two DNS records:
   * **TXT** `_storebuilder.<domain>` = `storebuilder-verify=<token>`;
   * **CNAME** `<domain>` → `<label>.<root>`, or for a bare domain (`example.ir`) **A** records with the server's IP.
3. Wait: the `domains-check` worker job checks every unverified domain of the last 72 hours every 5 minutes (`pnpm domains:check`; one JSON line of counts, activations audited without an actor). «بررسی رکوردها» checks at once.

**Activation and after:**
* The domain becomes **active** only when both records pass.
* The store is then served there, its subdomain pages redirect (301) to it, and the payment return address and SMS links use it.
* Caddy obtains the certificate on the first visit, after asking `GET /api/internal/tls/ask`. That endpoint answers 200 only for a verified domain, and the edge never routes it.

**Operations:**
* **Ports 80 and 443 must be reachable from the internet.** Let's Encrypt validates every custom domain on its first request (HTTP-01 / TLS-ALPN).
* **Let's Encrypt from the server:** check before launch that the server can reach it (`curl -sI https://acme-v02.api.letsencrypt.org/directory`).
* **A changed server IP breaks every bare-domain store.** Their A records point at the IP, while CNAME stores follow the root automatically. Tell those merchants before an IP change.
* **A domain held by another store:** a verified domain is never taken over. An unverified claim older than 72 h is released automatically, and audited as `domain.custom_removed` with reason `stale_claim`.
  * If a merchant proves they own a domain that is verified for another store (for example, a sold domain), support removes it by hand:
    ```sql
    DELETE FROM "Domain" WHERE "kind" = 'CUSTOM' AND "host" = '<host>';
    ```
  * Record why in the support ticket.
* **Caches:** a change takes effect at once on the API instance that made it, and within 30 s everywhere else (host caches in the API and the web app).
* **Our nameservers (PowerDNS):**
  * The test server runs PowerDNS as the `pdns` service, built from Debian's package through `APT_MIRROR` (`deploy/test-server/pdns/`; the official image cannot be pulled through the Docker Hub mirror reachable from Iran), with profile `dns` and zones in SQLite on the `pdnsdata` volume (`deploy/test-server/README.md`, step 13). Port 53 UDP and TCP is published on the public IP only; the API on 8081 is never published, is reachable only from the Docker networks, and needs `DNS_HOSTING_API_KEY`.
  * Both nameservers currently resolve to the same server: when it is down, every domain on our nameservers is down too, email included. Move to a second server (and a dedicated DNS domain) once there are more than about ten such merchants; changing only the A record of `ns2` needs nothing from merchants, while a NEW nameserver name needs every merchant to change it at the registrar.
  * Check a zone: `nslookup <domain> <server IP>`. Logs: `$DC logs pdns`.
  * Records beyond the copied ones (e.g. DKIM): support adds them through the PowerDNS API (`PATCH /api/v1/servers/localhost/zones/<domain>.` with the API key, from inside the Docker network) until the panel has a record editor.
* **Audit:** `domain.custom_added`, `domain.custom_verified` and `domain.custom_removed` are in the store's activity log.
* **Payment gateways:** the merchant registers the custom domain at Zarinpal or Aghaye Pardakht. The return address shown in «روش‌های پرداخت» already uses it.

## Incidents: first five minutes
1. `curl -fsS https://<root>/api/ready` and `$DC ps`. `503` names the failing dependency (`database` / `storage`).
2. `$DC logs --since 15m app | grep '"level":"error"'`; `startup.refused` lines name the invalid variable. Caddy: `$DC logs caddy`.
3. Database down → check disk (`df -h`, `docker system df`), then `$DC restart postgres`; restore only if the data directory is damaged.
4. Bad release → roll back as above.
5. Publishing stuck/slow → `pnpm publish:stats`-style investigation in `docs/publishing.md`; the draft lock timeout (5 s) and the publish lock budget keep the platform responsive meanwhile.

## What this runbook does not cover (phase 14)
Server provisioning and hardening, DNS and wildcard certificates (Caddy needs the DNS-provider module and token), the off-server backup target, monitoring and alert routing, mail transport, final legal text, the first real deployment.
