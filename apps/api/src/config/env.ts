import { z } from "zod";
import { StorageConfigError, getStorageConfig, type StorageConfig } from "../lib/storage/config.js";
import { DsnError, parseDsn, type Dsn } from "@store-builder/shared/observability/error-report";
import { parseMasterKeys, type MasterKeys } from "../platform/crypto/envelope.js";

/**
 * The ONLY place that interprets environment variables (an architecture test enforces it). Everything else receives the
 * validated `ApiConfig`. Problems name VARIABLES only, never values (they can be secrets).
 *
 * Strictness mirrors the web app (decision D13-3): outside NODE_ENV "development" or "test" the process refuses to start
 * unless the configuration is complete and safe. Plain http is accepted only for a loopback root domain.
 */
/**
 * ADR 0005 §17.2 (D-19 revision): the deployment's explicit identity. Staging and production both run NODE_ENV=production, so the
 * payment sandbox rule cannot rely on NODE_ENV. "production" categorically disables payment sandbox mode (see effectiveSandbox).
 */
export type AppEnv = "development" | "test" | "staging" | "production";

export interface ApiConfig {
  nodeEnv: string;
  /** Deployment identity (APP_ENV); fixed at start-up, never changed at runtime. */
  appEnv: AppEnv;
  production: boolean;
  host: string;
  port: number;
  databaseUrl: string;
  /** Bare host name of the platform (the origin the browser app and the API share), e.g. "example.com" or "localhost:3000". */
  rootDomain: string;
  protocol: "http" | "https";
  /**
   * D-DOMAINS: the server's public IPv4 addresses for merchants' own domains (CUSTOM_DOMAIN_ORIGIN_IPS, comma separated). Set only when a
   * CDN proxy (e.g. ArvanCloud) is in front of the root domain: the root then resolves to the CDN, but a merchant's domain must point
   * straight at our server (A record), so the check compares against these addresses and the panel shows them. Empty = the root's own.
   */
  customDomainOriginIps?: readonly string[];
  /**
   * Custom domains on our own nameservers (DNS_HOSTING_API_URL + DNS_HOSTING_API_KEY + DNS_HOSTING_NAMESERVERS): the PowerDNS API on the
   * internal network and the nameserver names merchants enter at the registrar. null = mode "nameservers" is not offered.
   */
  dnsHosting?: { apiUrl: string; apiKey: string; nameservers: readonly string[] } | null;
  /** Tests only (TOROB_PUBLIC_KEY_PEM_FOR_TESTS outside production): the key Torob's request tokens are checked with; Torob's real key otherwise. */
  torobPublicKeyPem?: string;
  /** Number of trusted reverse-proxy hops in front of the API (Caddy = 1); 0 trusts no forwarding header. */
  trustProxyHops: number;
  /** Origins allowed to send state-changing requests (see OriginGuard). */
  allowedOrigins: readonly string[];
  /** Maximum JSON body size in bytes. */
  bodyLimitBytes: number;
  /** HMAC secret that signs the session JWT (AUTH_SECRET). Never logged. */
  authSecret: string;
  /** Session cookie lifetime in seconds. */
  sessionMaxAgeSeconds: number;
  /** Object storage (S3-compatible). Required in production; in development `null` means uploads are unavailable. */
  storage: StorageConfig | null;
  /** Where rate-limit counters live ("memory" is for single-process development and tests only). */
  rateLimitBackend: "postgres" | "memory";
  /** True when the platform is served over https: the cookie is then `Secure` and uses the `__Host-` prefix. */
  secureCookies: boolean;
  /**
   * Master keys of the store-secret envelope encryption (phase 2.4, D24-1): SECRETS_MASTER_KEYS + SECRETS_ACTIVE_KEY_ID. null = the
   * secrets feature is off (its endpoints answer "not configured"). Key material never leaves this object and is never logged.
   */
  secrets: MasterKeys | null;
  /** Metrics endpoint and error tracking of this process (phase 2.6). */
  observability: ObservabilityConfig;
  /**
   * Development and test only (CUSTOMER_OTP_DEV_LOG=true): shopper sign-in codes are written to the API log instead of being sent by SMS,
   * so the SMS sign-in can be tried without an SMS account. Refused at start-up outside development/test.
   */
  customerOtpDevLog?: boolean;
  /**
   * Development and test only (ZARINPAL_DEV_BASE_URL=http://127.0.0.1:PORT): payments go to a LOCAL fake gateway instead of Zarinpal, so the
   * online-payment flow can be tried end to end offline. Loopback http addresses only; refused at start-up outside development/test.
   */
  zarinpalDevBaseUrl?: string;
  /** Development and test only (AQAYEPARDAKHT_DEV_BASE_URL, loopback only): a local fake Aghaye Pardakht (D35c-1). */
  aqayepardakhtDevBaseUrl?: string;
}


/**
 * Phase 2.6 (ADR 0002): both parts are optional and OFF when their variables are empty; a value that is set but invalid refuses to start
 * (like the secrets keys), so a typo never silently disables monitoring in production. The DSN is an ingest key: never logged.
 */
export interface ObservabilityConfig {
  /** Prometheus endpoint (METRICS_PORT, METRICS_HOST) on its own port, never routed by the reverse proxy. null = off. */
  metrics: { port: number; host: string } | null;
  /** Error tracking to a self-hosted GlitchTip (ERROR_TRACKING_DSN, ERROR_TRACKING_ENVIRONMENT, APP_RELEASE). null = off. */
  errorTracking: { dsn: Dsn; environment: string; release?: string } | null;
}

export class EnvError extends Error {
  readonly problems: readonly string[];
  constructor(problems: readonly string[]) {
    super(`Invalid environment: ${problems.join("; ")}`);
    this.name = "EnvError";
    this.problems = problems;
  }
}

const HOST_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*(?::\d{1,5})?$/i;

const PLACEHOLDER_SECRET = /change[-_ ]?me|example|placeholder|your[-_ ]?secret|secret123|password/i;
const DEV_SECRET = "development-only-secret-not-for-production-0000";
export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

const schema = z.object({
  AUTH_SECRET: z.string().min(32, "at least 32 characters (openssl rand -base64 32)"),
  API_HOST: z.string().min(1).default("0.0.0.0"),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\/.+/, "a postgresql:// URL"),
  APP_ROOT_DOMAIN: z.string().regex(HOST_RE, "a bare host name, optionally with :port"),
  APP_PROTOCOL: z.enum(["http", "https"]),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
  RATE_LIMIT_BACKEND: z.enum(["postgres", "memory"]).default("postgres"),
  API_BODY_LIMIT_BYTES: z.coerce.number().int().min(1024).max(10_485_760).default(1_048_576),
});

const blank = (v: string | undefined) => (v === undefined || v.trim() === "" ? undefined : v.trim());

export interface CustomDomainSettings {
  customDomainOriginIps: string[];
  dnsHosting: { apiUrl: string; apiKey: string; nameservers: readonly string[] } | null;
}

/** CUSTOM_DOMAIN_ORIGIN_IPS and DNS_HOSTING_*: read by the API and by the domains-check job (the same rules). Throws EnvError (names only). */
export function readCustomDomainSettings(env: Record<string, string | undefined>): CustomDomainSettings {
  const originIps = (blank(env.CUSTOM_DOMAIN_ORIGIN_IPS) ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
  if (originIps.some((ip) => !IPV4.test(ip))) throw new EnvError(["CUSTOM_DOMAIN_ORIGIN_IPS: comma-separated IPv4 addresses"]);

  const hostingUrl = blank(env.DNS_HOSTING_API_URL);
  const hostingKey = blank(env.DNS_HOSTING_API_KEY);
  const hostingNs = (blank(env.DNS_HOSTING_NAMESERVERS) ?? "").split(",").map((s) => s.trim().toLowerCase().replace(/\.$/, "")).filter(Boolean);
  let dnsHosting: CustomDomainSettings["dnsHosting"] = null;
  if (hostingUrl || hostingKey || hostingNs.length) {
    const p: string[] = [];
    if (!hostingUrl || !/^https?:\/\/[a-z0-9.-]+(:\d{1,5})?\/?$/i.test(hostingUrl)) p.push("DNS_HOSTING_API_URL: the PowerDNS API base URL, e.g. http://pdns:8081");
    if (!hostingKey || hostingKey.length < 24) p.push("DNS_HOSTING_API_KEY: at least 24 characters (openssl rand -hex 24)");
    if (hostingNs.length < 2 || !hostingNs.every((n) => HOST_RE.test(n) && n.includes(".") && !n.includes(":"))) p.push("DNS_HOSTING_NAMESERVERS: at least two host names, comma separated");
    if (p.length) throw new EnvError(p);
    dnsHosting = { apiUrl: hostingUrl!, apiKey: hostingKey!, nameservers: hostingNs };
  }
  return { customDomainOriginIps: originIps, dnsHosting };
}

/** Reads the phase-2.6 variables; problems are appended (names only). `busyPort` is the API port, which the metrics port may not reuse. */
export function readObservability(env: Record<string, string | undefined>, dev: boolean, problems: string[], busyPort?: number): ObservabilityConfig {
  let metrics: ObservabilityConfig["metrics"] = null;
  const port = blank(env.METRICS_PORT);
  if (port !== undefined) {
    const n = /^\d{1,5}$/.test(port) ? Number(port) : NaN;
    if (!(n >= 1 && n <= 65535) || n === busyPort) problems.push("METRICS_PORT: a free port number (not the API port)");
    // Inside a container the internal network must reach it; on a development machine only this machine.
    else metrics = { port: n, host: blank(env.METRICS_HOST) ?? (dev ? "127.0.0.1" : "0.0.0.0") };
  }
  let errorTracking: ObservabilityConfig["errorTracking"] = null;
  const raw = blank(env.ERROR_TRACKING_DSN);
  if (raw !== undefined) {
    const environment = blank(env.ERROR_TRACKING_ENVIRONMENT) ?? (dev ? "development" : "production");
    const release = blank(env.APP_RELEASE);
    let dsn: Dsn | null = null;
    try {
      dsn = parseDsn(raw);
    } catch (e) {
      if (!(e instanceof DsnError)) throw e;
      problems.push(e.message);
    }
    if (!/^[a-z0-9_-]{1,32}$/i.test(environment)) problems.push("ERROR_TRACKING_ENVIRONMENT: letters, digits, - and _ (at most 32)");
    if (release !== undefined && !/^[\w.+-]{1,64}$/.test(release)) problems.push("APP_RELEASE: letters, digits and . + - _ (at most 64)");
    if (dsn) errorTracking = { dsn, environment, ...(release ? { release } : {}) };
  }
  return { metrics, errorTracking };
}


const isNonProduction = (nodeEnv: string) => nodeEnv === "development" || nodeEnv === "test";

/**
 * APP_ENV rule (ADR 0005 §17.2), shared by the API, the worker and the payment jobs. Fail-closed:
 *  - NODE_ENV development|test: APP_ENV unset or equal to NODE_ENV;
 *  - otherwise APP_ENV must be exactly "staging" or "production"; missing or anything else refuses start-up.
 * The problem names the variable only.
 */
export function resolveAppEnv(env: Record<string, string | undefined>): { appEnv: AppEnv } | { problem: string } {
  const nodeEnv = env.NODE_ENV ?? "";
  const raw = (env.APP_ENV ?? "").trim();
  if (isNonProduction(nodeEnv)) {
    if (raw && raw !== nodeEnv) return { problem: `APP_ENV: must be unset or "${nodeEnv}" when NODE_ENV is "${nodeEnv}"` };
    return { appEnv: nodeEnv as AppEnv };
  }
  if (raw === "staging" || raw === "production") return { appEnv: raw };
  return { problem: 'APP_ENV: required, "staging" or "production" (the deployment identity; payment sandbox mode is refused in production)' };
}

/** D-19: payment sandbox mode applies only when the platform switch is on AND the deployment is not production. */
export const effectiveSandbox = (stored: boolean, appEnv: AppEnv): boolean => stored && appEnv !== "production";
const isLoopbackRoot = (root: string) => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(root);

/**
 * Configuration of the worker process (phase 2.2: outbox relay + queue consumers). The API itself never talks to the queue: it only
 * writes outbox rows, so a Valkey outage cannot take the API down.
 */
export interface WorkerConfig {
  nodeEnv: string;
  /** Deployment identity (APP_ENV), same rule as the API: the worker reconciles payments. */
  appEnv: AppEnv;
  production: boolean;
  databaseUrl: string;
  /** Valkey/Redis URL of the queue (secret: may carry a password). Never logged. */
  redisUrl: string;
  observability: ObservabilityConfig;
  /**
   * Phase 3.6 (order SMS): the worker builds order links (store origin + the order's access token, HMAC of AUTH_SECRET) and reads the
   * Kavenegar key (a platform secret: needs the master keys). Same variables as the API. Absent outside production = order SMS off.
   */
  orderSms: { authSecret: string; rootDomain: string; protocol: "http" | "https"; secrets: MasterKeys | null; devLog: boolean } | null;
}

const workerSchema = z.object({
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\/.+/, "a postgresql:// URL"),
  REDIS_URL: z.string().regex(/^rediss?:\/\/.+/, "a redis:// or rediss:// URL"),
});

export function loadWorkerConfig(env: Record<string, string | undefined>): WorkerConfig {
  const nodeEnv = env.NODE_ENV ?? "";
  const dev = isNonProduction(nodeEnv);
  const parsed = workerSchema.safeParse({
    DATABASE_URL: blank(env.DATABASE_URL),
    // Development convenience only: the local Valkey of docker-compose.yml. Production has no default.
    REDIS_URL: blank(env.REDIS_URL) ?? (dev ? "redis://localhost:6379" : undefined),
  });
  const problems = parsed.success ? [] : parsed.error.issues.map((i) => `${String(i.path[0])}: ${i.message}`);
  const identity = resolveAppEnv(env);
  if ("problem" in identity) problems.push(identity.problem);
  const observability = readObservability(env, dev, problems);
  if (parsed.success && !dev) {
    // Defense in depth: even on the internal network the queue must require a password outside development.
    let password = "";
    try {
      password = new URL(parsed.data.REDIS_URL).password;
    } catch {
      problems.push("REDIS_URL: not a valid URL");
    }
    if (!password && problems.length === 0) problems.push("REDIS_URL: must carry a password in production (redis://:<password>@host:6379)");
  }
  // Phase 3.6: what order SMS need (the API's own variables; the production compose file gives the worker the API's environment).
  const authSecret = blank(env.AUTH_SECRET) ?? (dev ? DEV_SECRET : undefined);
  const rootDomain = blank(env.APP_ROOT_DOMAIN) ?? (dev ? "localhost:3000" : undefined);
  const protocol = blank(env.APP_PROTOCOL) ?? (dev ? "http" : undefined);
  const keys = parseMasterKeys(env.SECRETS_MASTER_KEYS, env.SECRETS_ACTIVE_KEY_ID);
  if (keys && "error" in keys) problems.push(keys.error);
  if (env.ORDER_SMS_DEV_LOG && !dev) problems.push("ORDER_SMS_DEV_LOG is for development and tests only (messages would be written to the log)");
  const smsReady = authSecret && authSecret.length >= 32 && rootDomain && /^[a-z0-9.-]+(:\d+)?$/i.test(rootDomain) && (protocol === "http" || protocol === "https");
  if (!dev && !smsReady) problems.push("AUTH_SECRET, APP_ROOT_DOMAIN and APP_PROTOCOL are needed by the worker for order SMS (same values as the API)");
  if (problems.length > 0 || !parsed.success) throw new EnvError(problems);
  const orderSms = smsReady
    ? { authSecret: authSecret!, rootDomain: rootDomain!, protocol: protocol as "http" | "https", secrets: keys && !("error" in keys) ? keys : null, devLog: dev && env.ORDER_SMS_DEV_LOG === "true" }
    : null;
  return { nodeEnv, appEnv: (identity as { appEnv: AppEnv }).appEnv, production: !dev, databaseUrl: parsed.data.DATABASE_URL, redisUrl: parsed.data.REDIS_URL, observability, orderSms };
}

export function loadConfig(env: Record<string, string | undefined>): ApiConfig {
  const nodeEnv = env.NODE_ENV ?? "";
  const dev = isNonProduction(nodeEnv);
  const parsed = schema.safeParse({
    AUTH_SECRET: blank(env.AUTH_SECRET) ?? (dev ? DEV_SECRET : undefined),
    API_HOST: blank(env.API_HOST),
    API_PORT: blank(env.API_PORT),
    DATABASE_URL: blank(env.DATABASE_URL),
    // Development convenience only: the web app's default root domain. Production has no default.
    APP_ROOT_DOMAIN: blank(env.APP_ROOT_DOMAIN) ?? (dev ? "localhost:3000" : undefined),
    APP_PROTOCOL: blank(env.APP_PROTOCOL) ?? (dev ? "http" : undefined),
    TRUST_PROXY_HOPS: blank(env.TRUST_PROXY_HOPS),
    RATE_LIMIT_BACKEND: blank(env.RATE_LIMIT_BACKEND),
    API_BODY_LIMIT_BYTES: blank(env.API_BODY_LIMIT_BYTES),
  });
  const problems: string[] = [];
  const identity = resolveAppEnv(env);
  if ("problem" in identity) problems.push(identity.problem);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) problems.push(`${String(issue.path[0])}: ${issue.message}`);
  }
  const d = parsed.success ? parsed.data : null;
  if (d && !dev) {
    if (d.APP_PROTOCOL !== "https" && !(d.APP_PROTOCOL === "http" && isLoopbackRoot(d.APP_ROOT_DOMAIN))) {
      problems.push('APP_PROTOCOL: must be "https" in production');
    }
    if (PLACEHOLDER_SECRET.test(d.AUTH_SECRET)) problems.push("AUTH_SECRET: looks like a placeholder; generate a real secret");
    if (d.TRUST_PROXY_HOPS < 1) problems.push("TRUST_PROXY_HOPS: must be at least 1 behind the reverse proxy");
  }
  let storage: StorageConfig | null = null;
  try {
    storage = getStorageConfig(env);
  } catch (e) {
    if (!(e instanceof StorageConfigError)) throw e;
    if (!dev) problems.push(e.message.replace("Invalid or missing storage configuration: ", "S3 configuration invalid or missing: "));
  }
  if (d && !dev && d.RATE_LIMIT_BACKEND === "memory") problems.push('RATE_LIMIT_BACKEND: "memory" is for single-process development only');
  const secrets = parseMasterKeys(env.SECRETS_MASTER_KEYS, env.SECRETS_ACTIVE_KEY_ID);
  if (secrets && "error" in secrets) problems.push(secrets.error); // half or invalid configuration refuses to start, in every environment
  const observability = readObservability(env, dev, problems, d?.API_PORT);
  if (env.CUSTOMER_OTP_DEV_LOG && !dev) problems.push("CUSTOMER_OTP_DEV_LOG is for development and tests only (sign-in codes would be written to the log)");
  const zpDev = env.ZARINPAL_DEV_BASE_URL;
  if (zpDev && !dev) problems.push("ZARINPAL_DEV_BASE_URL is for development and tests only (payments would go to a fake gateway)");
  if (zpDev && !/^http:\/\/(127\.0\.0\.1|localhost):\d{2,5}$/.test(zpDev)) problems.push("ZARINPAL_DEV_BASE_URL must be http://127.0.0.1:PORT or http://localhost:PORT");
  const apDev = env.AQAYEPARDAKHT_DEV_BASE_URL;
  if (apDev && !dev) problems.push("AQAYEPARDAKHT_DEV_BASE_URL is for development and tests only (payments would go to a fake gateway)");
  if (apDev && !/^http:\/\/(127\.0\.0\.1|localhost):\d{2,5}$/.test(apDev)) problems.push("AQAYEPARDAKHT_DEV_BASE_URL must be http://127.0.0.1:PORT or http://localhost:PORT");
  if (problems.length > 0 || !d) throw new EnvError(problems);

  const { customDomainOriginIps: originIps, dnsHosting } = readCustomDomainSettings(env);

  const base = `${d.APP_PROTOCOL}://${d.APP_ROOT_DOMAIN}`;
  const origins = new Set<string>([base, `${d.APP_PROTOCOL}://www.${d.APP_ROOT_DOMAIN}`]);
  if (dev) for (const o of ["http://localhost:3000", "http://localhost:3100"]) origins.add(o);

  return {
    nodeEnv,
    appEnv: (identity as { appEnv: AppEnv }).appEnv,
    production: !dev,
    host: d.API_HOST,
    port: d.API_PORT,
    databaseUrl: d.DATABASE_URL,
    rootDomain: d.APP_ROOT_DOMAIN,
    protocol: d.APP_PROTOCOL,
    trustProxyHops: d.TRUST_PROXY_HOPS,
    customDomainOriginIps: originIps,
    dnsHosting,
    ...(dev && env.TOROB_PUBLIC_KEY_PEM_FOR_TESTS ? { torobPublicKeyPem: env.TOROB_PUBLIC_KEY_PEM_FOR_TESTS } : {}),
    allowedOrigins: [...origins],
    bodyLimitBytes: d.API_BODY_LIMIT_BYTES,
    authSecret: d.AUTH_SECRET,
    sessionMaxAgeSeconds: SESSION_MAX_AGE_SECONDS,
    storage,
    rateLimitBackend: d.RATE_LIMIT_BACKEND,
    secureCookies: d.APP_PROTOCOL === "https",
    secrets: secrets && !("error" in secrets) ? secrets : null,
    observability,
    customerOtpDevLog: dev && env.CUSTOMER_OTP_DEV_LOG === "true",
    ...(dev && zpDev ? { zarinpalDevBaseUrl: zpDev } : {}),
    ...(dev && apDev ? { aqayepardakhtDevBaseUrl: apDev } : {}),
  };
}
