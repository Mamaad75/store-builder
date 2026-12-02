import { EnvError, readCustomDomainSettings } from "../src/config/env.js";
import { createStoreDomainsService } from "../src/modules/domains/domains.api.js";
import { db } from "../src/lib/db.js";
import { bootstrapJob } from "./bootstrap.js";

bootstrapJob({ storage: false });

/**
 * The `domains-check` job, every 5 minutes in the worker: the unverified custom domains of the last 72 hours are checked in DNS (nameservers
 * delegated to us, or the TXT + routing records), so they become active without the merchant pressing «بررسی رکوردها». Prints one JSON
 * line of counts (never a host). A domain that is not ready yet is normal and checked again next time; exit 1 = the run itself crashed.
 */
async function main() {
  const root = process.env.APP_ROOT_DOMAIN?.trim();
  const protocol = process.env.APP_PROTOCOL === "http" ? "http" : "https";
  if (!root) {
    console.error(JSON.stringify({ event: "domains.check_refused", problem: "APP_ROOT_DOMAIN is required" }));
    process.exitCode = 1;
    return;
  }
  let settings;
  try {
    settings = readCustomDomainSettings(process.env);
  } catch (e) {
    console.error(JSON.stringify({ event: "domains.check_refused", problem: e instanceof EnvError ? e.problems.join("; ") : "invalid configuration" }));
    process.exitCode = 1;
    return;
  }
  const domains = createStoreDomainsService({
    rootDomain: root,
    protocol,
    originIps: settings.customDomainOriginIps,
    hosting: settings.dnsHosting,
    // The job is the only caller of these checks; it is bounded by its own schedule, not by the per-store limiter.
    limiter: { consume: async () => ({ allowed: true, retryAfterSeconds: 0 }) },
  });
  const report = await domains.checkPending();
  console.log(JSON.stringify({ event: "domains.checked", ...report }));
}

main()
  .catch((e: unknown) => {
    console.error(JSON.stringify({ event: "domains.check_crashed", errorClass: e instanceof Error ? e.name : "UnknownError" }));
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
