import { describe, expect, it } from "vitest";
import { EnvError, effectiveSandbox, loadConfig, loadWorkerConfig, resolveAppEnv } from "../config/env.js";

const prod = {
  NODE_ENV: "production",
  APP_ENV: "production",
  DATABASE_URL: "postgresql://u:SECRETPW@db:5432/x",
  APP_ROOT_DOMAIN: "example.com",
  APP_PROTOCOL: "https",
  TRUST_PROXY_HOPS: "1",
  AUTH_SECRET: "k3Jx9fQ2vLmZp8RtYw1uB6nCdE4gHs7A",
  S3_ENDPOINT: "https://s3.example.net",
  S3_BUCKET: "media-bucket",
  S3_ACCESS_KEY_ID: "AKIAEXAMPLE",
  S3_SECRET_ACCESS_KEY: "s3-secret-value",
  S3_PUBLIC_BASE_URL: "https://media.example.net/media-bucket",
};

describe("loadConfig", () => {
  it("accepts a complete production configuration", () => {
    const c = loadConfig(prod);
    expect(c.production).toBe(true);
    expect(c.port).toBe(4000);
    expect(c.allowedOrigins).toContain("https://example.com");
  });
  it("CUSTOM_DOMAIN_ORIGIN_IPS: comma-separated IPv4 addresses, empty by default", () => {
    expect(loadConfig(prod).customDomainOriginIps).toEqual([]);
    expect(loadConfig({ ...prod, CUSTOM_DOMAIN_ORIGIN_IPS: " 95.38.176.68 , 10.0.0.1" }).customDomainOriginIps).toEqual(["95.38.176.68", "10.0.0.1"]);
    for (const bad of ["95.38.176", "example.com", "300.1.1.1", "::1"]) expect(() => loadConfig({ ...prod, CUSTOM_DOMAIN_ORIGIN_IPS: bad }), bad).toThrow(EnvError);
  });
  it("DNS hosting (our nameservers): all three settings or none; a short key or a single nameserver is refused", () => {
    expect(loadConfig(prod).dnsHosting).toBeNull();
    const ok = { ...prod, DNS_HOSTING_API_URL: "http://pdns:8081", DNS_HOSTING_API_KEY: "k".repeat(48), DNS_HOSTING_NAMESERVERS: "NS1.onyshop.ir., ns2.onyshop.ir" };
    expect(loadConfig(ok).dnsHosting).toEqual({ apiUrl: "http://pdns:8081", apiKey: "k".repeat(48), nameservers: ["ns1.onyshop.ir", "ns2.onyshop.ir"] });
    for (const bad of [{ DNS_HOSTING_API_KEY: "short" }, { DNS_HOSTING_NAMESERVERS: "ns1.onyshop.ir" }, { DNS_HOSTING_API_URL: "pdns:8081" }, { DNS_HOSTING_API_URL: undefined }]) {
      expect(() => loadConfig({ ...ok, ...bad }), JSON.stringify(bad)).toThrow(EnvError);
    }
    try {
      loadConfig({ ...ok, DNS_HOSTING_NAMESERVERS: "x" });
    } catch (e) {
      expect((e as Error).message).not.toContain("k".repeat(48)); // the key never appears in the error
    }
  });
  it("defaults development to localhost", () => {
    const c = loadConfig({ NODE_ENV: "development", DATABASE_URL: prod.DATABASE_URL });
    expect(c.rootDomain).toBe("localhost:3000");
    expect(c.production).toBe(false);
  });
  it("production needs complete S3 settings, names variables only, and development may go without storage", () => {
    expect(() => loadConfig({ ...prod, S3_BUCKET: undefined })).toThrow(/S3 configuration invalid or missing/);
    try {
      loadConfig({ ...prod, S3_BUCKET: undefined, S3_SECRET_ACCESS_KEY: "leak-me" });
    } catch (e) {
      expect((e as Error).message).not.toContain("leak-me");
    }
    expect(loadConfig({ NODE_ENV: "development", DATABASE_URL: prod.DATABASE_URL }).storage).toBeNull();
    expect(loadConfig(prod).storage?.bucket).toBe("media-bucket");
  });
  it("refuses RATE_LIMIT_BACKEND=memory in production", () => {
    expect(() => loadConfig({ ...prod, RATE_LIMIT_BACKEND: "memory" })).toThrow(/RATE_LIMIT_BACKEND/);
    expect(loadConfig({ NODE_ENV: "development", DATABASE_URL: prod.DATABASE_URL, RATE_LIMIT_BACKEND: "memory" }).rateLimitBackend).toBe("memory");
  });
  it("refuses production without protocol, domain or proxy hops", () => {
    expect(() => loadConfig({ NODE_ENV: "production", DATABASE_URL: prod.DATABASE_URL })).toThrow(EnvError);
    expect(() => loadConfig({ ...prod, TRUST_PROXY_HOPS: "0" })).toThrow(/TRUST_PROXY_HOPS/);
    expect(() => loadConfig({ ...prod, APP_PROTOCOL: "http" })).toThrow(/APP_PROTOCOL/);
  });
  it("requires a strong, non-placeholder AUTH_SECRET in production and has a development default", () => {
    expect(() => loadConfig({ ...prod, AUTH_SECRET: undefined })).toThrow(/AUTH_SECRET/);
    expect(() => loadConfig({ ...prod, AUTH_SECRET: "short" })).toThrow(/AUTH_SECRET/);
    expect(() => loadConfig({ ...prod, AUTH_SECRET: "please-change-me-please-change-me-0123456" })).toThrow(/placeholder/);
    expect(loadConfig({ NODE_ENV: "development", DATABASE_URL: prod.DATABASE_URL }).authSecret.length).toBeGreaterThanOrEqual(32);
  });
  it("marks cookies secure only over https", () => {
    expect(loadConfig(prod).secureCookies).toBe(true);
    expect(loadConfig({ ...prod, APP_PROTOCOL: "http", APP_ROOT_DOMAIN: "localhost:3000" }).secureCookies).toBe(false);
  });
  it("allows plain http only on a loopback root", () => {
    expect(loadConfig({ ...prod, APP_PROTOCOL: "http", APP_ROOT_DOMAIN: "localhost:8443" }).protocol).toBe("http");
  });
  it("treats an unknown NODE_ENV as production", () => {
    expect(() => loadConfig({ DATABASE_URL: prod.DATABASE_URL })).toThrow(EnvError);
  });
  it("never puts a value in the error", () => {
    try {
      loadConfig({ ...prod, DATABASE_URL: "mysql://u:SECRETPW@h/x" });
      expect.unreachable();
    } catch (e) {
      expect((e as Error).message).not.toContain("SECRETPW");
      expect((e as Error).message).not.toContain(prod.AUTH_SECRET);
    }
  });
});

describe("loadWorkerConfig (phase 2.2)", () => {
  const worker = {
    NODE_ENV: "production",
    APP_ENV: "production",
    DATABASE_URL: "postgresql://u:SECRETPW@db:5432/x",
    REDIS_URL: "redis://:QUEUEPW@valkey:6379",
    AUTH_SECRET: "q7Hc2Ls9Wm4Rt8Yv1Bn6Xk3Pd5Fg0Jz2Aw7Ue9Ir4",
    APP_ROOT_DOMAIN: "example.ir",
    APP_PROTOCOL: "https",
  };
  it("accepts a production configuration with a password-protected queue", () => {
    expect(loadWorkerConfig(worker)).toMatchObject({ production: true, redisUrl: worker.REDIS_URL, orderSms: { rootDomain: "example.ir", protocol: "https", devLog: false } });
  });
  it("phase 3.6: a production worker needs the API's AUTH_SECRET and domain (order links); ORDER_SMS_DEV_LOG only in development", () => {
    for (const k of ["AUTH_SECRET", "APP_ROOT_DOMAIN"] as const) {
      const { [k]: _gone, ...rest } = worker;
      void _gone;
      expect(() => loadWorkerConfig(rest)).toThrow(EnvError);
    }
    expect(() => loadWorkerConfig({ ...worker, ORDER_SMS_DEV_LOG: "true" })).toThrow(EnvError);
    expect(loadWorkerConfig({ NODE_ENV: "development", DATABASE_URL: worker.DATABASE_URL, ORDER_SMS_DEV_LOG: "true" }).orderSms).toMatchObject({ rootDomain: "localhost:3000", devLog: true });
  });
  it("defaults to the local Valkey only in development", () => {
    expect(loadWorkerConfig({ NODE_ENV: "development", DATABASE_URL: worker.DATABASE_URL }).redisUrl).toBe("redis://localhost:6379");
    expect(() => loadWorkerConfig({ NODE_ENV: "production", DATABASE_URL: worker.DATABASE_URL })).toThrow(EnvError);
  });
  it("refuses a production queue without a password, and a non-redis URL; problems name variables, never values", () => {
    for (const REDIS_URL of ["redis://valkey:6379", "http://valkey:6379"]) {
      try {
        loadWorkerConfig({ ...worker, REDIS_URL });
        expect.unreachable(REDIS_URL);
      } catch (e) {
        expect((e as EnvError).problems.join(" ")).toMatch(/^REDIS_URL/);
        expect((e as Error).message).not.toMatch(/SECRETPW|valkey:6379/);
      }
    }
  });
});

describe("secrets master keys (phase 2.4, D24-1)", () => {
  const key = Buffer.alloc(32, 9).toString("base64");
  it("absent = feature off; a valid list + active id = on; half or invalid configuration refuses to start without printing the key", () => {
    expect(loadConfig({ NODE_ENV: "development", DATABASE_URL: "postgresql://u:p@h:5432/d" }).secrets).toBeNull();
    const on = loadConfig({ NODE_ENV: "development", DATABASE_URL: "postgresql://u:p@h:5432/d", SECRETS_MASTER_KEYS: `k1:${key}`, SECRETS_ACTIVE_KEY_ID: "k1" }).secrets;
    expect(on?.activeId).toBe("k1");
    for (const env of [{ SECRETS_MASTER_KEYS: `k1:${key}` }, { SECRETS_ACTIVE_KEY_ID: "k1" }, { SECRETS_MASTER_KEYS: "k1:dG9vLXNob3J0", SECRETS_ACTIVE_KEY_ID: "k1" }]) {
      try {
        loadConfig({ NODE_ENV: "development", DATABASE_URL: "postgresql://u:p@h:5432/d", ...env });
        expect.unreachable(JSON.stringify(Object.keys(env)));
      } catch (e) {
        expect((e as EnvError).problems.join(" ")).toMatch(/SECRETS_/);
        expect((e as Error).message).not.toContain(key);
      }
    }
  });
});

describe("ADR 0004: development OTP delivery never reaches production", () => {
  it("CUSTOMER_OTP_DEV_LOG is refused unless NODE_ENV is development or test (an unset NODE_ENV counts as production)", () => {
    expect(() => loadConfig({ ...prod, CUSTOMER_OTP_DEV_LOG: "true" })).toThrow(EnvError);
    expect(() => loadConfig({ ...prod, NODE_ENV: undefined, CUSTOMER_OTP_DEV_LOG: "true" })).toThrow(EnvError);
    expect(() => loadConfig({ ...prod, NODE_ENV: "staging", CUSTOMER_OTP_DEV_LOG: "true" })).toThrow(EnvError);
    expect(loadConfig(prod).customerOtpDevLog).toBe(false);
    expect(loadConfig({ NODE_ENV: "development", DATABASE_URL: prod.DATABASE_URL, CUSTOMER_OTP_DEV_LOG: "true" }).customerOtpDevLog).toBe(true);
  });
});

describe("APP_ENV, the deployment identity (D-19, ADR 0005 §17.2)", () => {
  it("every NODE_ENV × APP_ENV combination: development/test default to themselves; anything else needs staging or production", () => {
    const table: [string | undefined, string | undefined, string | null][] = [
      ["development", undefined, "development"],
      ["development", "development", "development"],
      ["development", "production", null],
      ["development", "staging", null],
      ["test", undefined, "test"],
      ["test", "test", "test"],
      ["test", "production", null],
      ["production", "production", "production"],
      ["production", "staging", "staging"],
      ["production", " production ", "production"],
      ["production", undefined, null], // missing: refused (fail-closed)
      ["production", "", null],
      ["production", "Production", null],
      ["production", "prod", null],
      ["production", "development", null],
      ["production", "test", null],
      [undefined, undefined, null], // no NODE_ENV = production rules
    ];
    for (const [NODE_ENV, APP_ENV, expected] of table) {
      const r = resolveAppEnv({ NODE_ENV, APP_ENV });
      expect("appEnv" in r ? r.appEnv : null, `${NODE_ENV} × ${APP_ENV}`).toBe(expected);
      if (!("appEnv" in r)) expect(r.problem).toMatch(/^APP_ENV: /); // names the variable only
    }
  });

  it("the API and the worker refuse to start without a valid identity in production, and expose it when valid", () => {
    const apiNoEnv = Object.fromEntries(Object.entries(prod).filter(([k]) => k !== "APP_ENV"));
    expect(() => loadConfig(apiNoEnv)).toThrow(EnvError);
    expect(() => loadConfig({ ...prod, APP_ENV: "prod" })).toThrow(EnvError);
    expect(loadConfig(prod).appEnv).toBe("production");
    expect(loadConfig({ ...prod, APP_ENV: "staging" }).appEnv).toBe("staging");
    const w = { NODE_ENV: "production", DATABASE_URL: "postgresql://u:SECRETPW@db:5432/x", REDIS_URL: "redis://:QUEUEPW@valkey:6379", AUTH_SECRET: "q7Hc2Ls9Wm4Rt8Yv1Bn6Xk3Pd5Fg0Jz2Aw7Ue9Ir4", APP_ROOT_DOMAIN: "example.ir", APP_PROTOCOL: "https" };
    expect(() => loadWorkerConfig(w)).toThrow(EnvError);
    expect(loadWorkerConfig({ ...w, APP_ENV: "production" }).appEnv).toBe("production");
    try {
      loadConfig(apiNoEnv);
    } catch (e) {
      expect((e as EnvError).problems.some((p) => p.startsWith("APP_ENV:"))).toBe(true);
    }
  });

  it("effective sandbox: never in production, whatever is stored; elsewhere it follows the stored switch", () => {
    expect(effectiveSandbox(true, "production")).toBe(false);
    expect(effectiveSandbox(false, "production")).toBe(false);
    for (const e of ["development", "test", "staging"] as const) {
      expect(effectiveSandbox(true, e)).toBe(true);
      expect(effectiveSandbox(false, e)).toBe(false);
    }
  });
});

