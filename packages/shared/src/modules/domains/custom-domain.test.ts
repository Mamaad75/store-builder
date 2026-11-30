import { describe, expect, it } from "vitest";
import { normalizeCustomHost, verifyRecordName, verifyRecordValue } from "./custom-domain.js";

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
