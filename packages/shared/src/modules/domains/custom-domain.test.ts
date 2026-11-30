import { describe, expect, it } from "vitest";
import { customLookupName, normalizeCustomHost, verifyRecordName, verifyRecordValue } from "./custom-domain.js";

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
