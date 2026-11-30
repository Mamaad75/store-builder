import { describe, expect, it } from "vitest";
import { foldFa } from "./useLocalTable";

describe("foldFa (local table search)", () => {
  it("reads Arabic kaf/yeh and Persian/Arabic digits like their Persian/Latin forms, case-insensitively", () => {
    expect(foldFa("كتاب علي")).toBe("کتاب علی");
    expect(foldFa("OFF۱۲٣")).toBe("off123");
  });
});
