import { describe, expect, it } from "vitest";
import { isBareDomain } from "./CustomDomainManager";

describe("isBareDomain (CNAME is impossible on a bare domain, so the panel asks for A records)", () => {
  it.each(["example.ir", "example.com", "example.co.ir", "example.ac.ir"])("%s is bare", (h) => expect(isBareDomain(h)).toBe(true));
  it.each(["www.example.ir", "shop.example.com", "www.example.co.ir", "a.b.example.ir"])("%s is not bare", (h) => expect(isBareDomain(h)).toBe(false));
});
