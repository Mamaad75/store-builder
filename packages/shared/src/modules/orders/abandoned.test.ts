import { describe, expect, it } from "vitest";
import { abandonedWindow, badgeText, isAbandoned, lastActivity, variantLabel } from "./abandoned.js";

const now = new Date("2026-12-16T12:00:00Z");
const ago = (min: number) => new Date(now.getTime() - min * 60_000);

describe("abandoned carts", () => {
  it("the last activity is the latest of the cart and its lines", () => {
    expect(lastActivity(ago(300), [ago(200), ago(30)])).toEqual(ago(30));
    expect(lastActivity(ago(10), [ago(200)])).toEqual(ago(10));
    expect(lastActivity(ago(10), [])).toEqual(ago(10));
  });

  it("abandoned: products, untouched for an hour, within the last 7 days", () => {
    expect(isAbandoned(ago(61), 1, now)).toBe(true);
    expect(isAbandoned(ago(60), 1, now)).toBe(true); // exactly an hour
    expect(isAbandoned(ago(59), 1, now)).toBe(false); // still shopping
    expect(isAbandoned(ago(60 * 24 * 7 - 1), 2, now)).toBe(true);
    expect(isAbandoned(ago(60 * 24 * 7 + 1), 2, now)).toBe(false); // older than the week
    expect(isAbandoned(ago(120), 0, now)).toBe(false); // empty (an order emptied it)
    expect(abandonedWindow(now)).toEqual({ from: ago(60 * 24 * 7), to: ago(60) });
  });

  it("variant labels and badge text", () => {
    expect(variantLabel([{ name: "رنگ", value: "قرمز" }, { name: "سایز", value: "L" }])).toBe("رنگ: قرمز، سایز: L");
    expect(variantLabel([{ name: 1 }, null, "x"])).toBeNull();
    expect(variantLabel(null)).toBeNull();
    expect(badgeText(7)).toBe("۷");
    expect(badgeText(99)).toBe("۹۹");
    expect(badgeText(100)).toBe("۹۹+");
  });
});
