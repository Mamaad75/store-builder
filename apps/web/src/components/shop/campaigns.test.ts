import { describe, expect, it } from "vitest";
import { countdownParts, countdownText } from "@/templates/common/Countdown";
import { fontFor } from "./WheelSvg";
import { landingRotation } from "./WheelLauncher";
import { shopApiPath } from "@/lib/shop/shop-route";

describe("storefront campaign helpers", () => {
  it("counts down in days and a clock, in Persian digits", () => {
    const end = new Date("2026-12-20T12:00:00Z");
    const at = (sec: number) => Math.floor(end.getTime() / 1000) - sec;
    expect(countdownParts(end.toISOString(), at(2 * 86_400 + 3 * 3600 + 14 * 60 + 5))).toEqual({ days: 2, clock: "۰۳:۱۴:۰۵" });
    expect(countdownText(end.toISOString(), at(59))).toBe("۰۰:۰۰:۵۹");
    expect(countdownText(end.toISOString(), at(2 * 86_400))).toBe("۲ روز و ۰۰:۰۰:۰۰");
    expect(countdownText(end.toISOString(), at(-5))).toBe("پایان یافت");
  });

  it("the wheel stops with the middle of the won slice under the pointer", () => {
    for (const n of [3, 6, 10]) {
      for (let i = 0; i < n; i++) {
        const r = landingRotation(i, n, 7);
        const sliceStartAtTop = (((i + 0.5) * 360) / n + r) % 360; // where the slice's middle ends up, clockwise from the top
        expect(Math.abs(sliceStartAtTop % 360)).toBeLessThan(1e-9);
        expect(r).toBeGreaterThanOrEqual(7 * 360);
      }
    }
  });

  it("labels shrink to fit their slice, within bounds", () => {
    expect(fontFor("پوچ", 6)).toBe(11);
    expect(fontFor("۵۰ هزار تومان تخفیف", 6)).toBeLessThan(fontFor("۵۰ هزار تومان", 6));
    expect(fontFor("x".repeat(24), 10)).toBe(6);
  });

  it("the wheel routes are forwarded on a store's own host, and nothing else new", () => {
    expect(shopApiPath("shop", "/api/shop/wheel")).toBe("/api/public/stores/shop/wheel");
    expect(shopApiPath("shop", "/api/shop/wheel/spin")).toBe("/api/public/stores/shop/wheel/spin");
    expect(shopApiPath("shop", "/api/shop/wheel/other")).toBeNull();
  });
});
