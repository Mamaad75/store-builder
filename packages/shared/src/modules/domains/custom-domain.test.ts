import { describe, expect, it } from "vitest";
import { addCustomDomainSchema, customLookupName, isApexDomain, normalizeCustomHost, verifyRecordName, verifyRecordValue } from "./custom-domain.js";

const ROOT = "platform.ir";
const n = (s: string) => normalizeCustomHost(s, ROOT);

describe("normalizeCustomHost", () => {
  it.each([
    ["shop.example.ir", "shop.example.ir"],
    ["  HTTPS://Shop.Example.IR/products?x=1 ", "shop.example.ir"],
    ["www.example.co.ir.", "www.example.co.ir"],
    ["example.com", "example.com"],
    ["فروشگاه.ایران", "xn--mgbtj4c7ad63e.xn--mgba3a4f16a"],
  ])("%s -> %s", (input, host) => {
    expect(n(input)).toEqual({ ok: true, host });
  });

  it.each([
    ["", "invalid"],
    ["localhost", "invalid"],
    ["example", "invalid"],
    ["-bad.example.ir", "invalid"],
    ["exa mple.ir", "invalid"],
    ["user@example.ir", "invalid"],
    ["example.ir:8443", "invalid"],
    ["95.38.176.68", "ip"],
    ["[::1]", "ip"],
    ["platform.ir", "platform"],
    ["shop.platform.ir", "platform"],
    ["a.localhost", "platform"],
    [`${"a".repeat(64)}.ir`, "invalid"],
  ])("%s is refused (%s)", (input, reason) => {
    expect(n(input)).toEqual({ ok: false, reason });
  });

  it("builds the ownership record", () => {
    expect(verifyRecordName("shop.example.ir")).toBe("_storebuilder.shop.example.ir");
    expect(verifyRecordValue("abc")).toBe("storebuilder-verify=abc");
  });
});

describe("customLookupName (which raw hosts the edge asks about)", () => {
  it("a plain domain, or one on the root's own port in development", () => {
    expect(customLookupName("shop.example.ir", "platform.ir")).toBe("shop.example.ir");
    expect(customLookupName("shop.example.test:3100", "localhost:3100")).toBe("shop.example.test");
  });
  it("never the platform, other ports, IPs or junk", () => {
    expect(customLookupName("x.platform.ir", "platform.ir")).toBeNull();
    expect(customLookupName("shop.example.ir:8080", "platform.ir")).toBeNull();
    expect(customLookupName("shop.example.test:9999", "localhost:3100")).toBeNull();
    expect(customLookupName("1.2.3.4", "platform.ir")).toBeNull();
    expect(customLookupName("localhost:3100", "localhost:3100")).toBeNull();
  });
});

describe("isApexDomain (only a registered domain can be delegated to our nameservers, and it cannot have a CNAME)", () => {
  it.each(["example.ir", "example.com", "example.co.ir", "example.ac.ir"])("%s is a registered domain", (h) => expect(isApexDomain(h)).toBe(true));
  it.each(["www.example.ir", "shop.example.com", "www.example.co.ir", "a.b.example.ir"])("%s is not", (h) => expect(isApexDomain(h)).toBe(false));
});

describe("addCustomDomainSchema", () => {
  it("takes an optional mode, records or nameservers, and nothing else", () => {
    expect(addCustomDomainSchema.safeParse({ host: "example.ir" }).success).toBe(true);
    expect(addCustomDomainSchema.safeParse({ host: "example.ir", mode: "nameservers" }).success).toBe(true);
    expect(addCustomDomainSchema.safeParse({ host: "example.ir", mode: "cname" }).success).toBe(false);
    expect(addCustomDomainSchema.safeParse({ host: "example.ir", extra: 1 }).success).toBe(false);
  });
});
