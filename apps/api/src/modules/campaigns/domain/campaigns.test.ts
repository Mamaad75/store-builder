import { describe, expect, it } from "vitest";
import { fieldErrorsOf, publicSlices, withState } from "./campaigns.js";

describe("campaigns domain", () => {
  it("a shopper's wheel has labels and colours only", () => {
    const wheel = { segments: [{ label: "۱۰٪", prize: "PERCENT", value: 10, weight: 70 }, { label: "پوچ", prize: "NONE", value: 0, weight: 30 }] };
    const slices = publicSlices(wheel);
    expect(slices).toEqual([{ label: "۱۰٪", color: "#e11d48" }, { label: "پوچ", color: "#f59e0b" }]);
    expect(JSON.stringify(slices)).not.toMatch(/weight|prize|value/);
  });

  it("state and field errors", () => {
    const c = { id: "c", title: "t", occasion: "YALDA" as const, startsAt: "2026-12-20T00:00:00.000Z", endsAt: "2026-12-22T00:00:00.000Z", active: true, createdAt: "", items: [] };
    expect(withState(c, new Date("2026-12-21T00:00:00Z")).state).toBe("running");
    expect(withState(c, new Date("2026-12-23T00:00:00Z")).state).toBe("ended");
    expect(fieldErrorsOf([{ path: ["items", 0, "percent"], message: "a" }, { path: [], message: "b" }])).toEqual({ "items.0.percent": ["a"], _: ["b"] });
  });
});
