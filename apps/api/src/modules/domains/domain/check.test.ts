import { describe, expect, it } from "vitest";
import { evaluateDomainCheck } from "./check.js";

const base = { token: "tok123", txt: ["storebuilder-verify=tok123"], hostIps: ["95.38.176.68"], platformIps: ["95.38.176.68"] };

describe("evaluateDomainCheck", () => {
  it("passes when the TXT value and the routing both match", () => expect(evaluateDomainCheck(base)).toBeNull());
  it("ownership comes first: a wrong or missing TXT fails even if routing is right", () => {
    expect(evaluateDomainCheck({ ...base, txt: [] })).toBe("txt_missing");
    expect(evaluateDomainCheck({ ...base, txt: ["storebuilder-verify=someone-else"] })).toBe("txt_missing");
    expect(evaluateDomainCheck({ ...base, txt: ["storebuilder-verify=tok1234"] })).toBe("txt_missing"); // exact, not a prefix
  });
  it("tolerates surrounding spaces and other TXT records on the same name", () => {
    expect(evaluateDomainCheck({ ...base, txt: ["v=spf1 -all", " storebuilder-verify=tok123 "] })).toBeNull();
  });
  it("routing: the host must resolve to one of our addresses", () => {
    expect(evaluateDomainCheck({ ...base, hostIps: [] })).toBe("not_pointing");
    expect(evaluateDomainCheck({ ...base, hostIps: ["1.2.3.4"] })).toBe("not_pointing");
    expect(evaluateDomainCheck({ ...base, hostIps: ["1.2.3.4", "95.38.176.68"] })).toBeNull();
    expect(evaluateDomainCheck({ ...base, platformIps: [] })).toBe("not_pointing");
  });
});
