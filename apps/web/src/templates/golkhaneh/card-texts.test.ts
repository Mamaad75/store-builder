import { describe, expect, it } from "vitest";
import { cardTexts, occasionOf } from "./card-texts";

describe("words for the card", () => {
  it("knows the occasion a category speaks of", () => {
    expect(occasionOf("گل تولد")?.name).toBe("تولد");
    expect(occasionOf("سالگرد ازدواج")?.name).toBe("عاشقانه");
    expect(occasionOf("خانه نو")?.name).toBe("خانهٔ نو");
    expect(occasionOf("خانهٔ نو")?.name).toBe("خانهٔ نو");
    expect(occasionOf("گیاه آپارتمانی")).toBeUndefined();
  });
  it("puts the shop's own occasions first and never repeats one", () => {
    const names = cardTexts(["گیاه", "تشکر", "هدیهٔ تشکر", "تولد"]).map((card) => card.name);
    expect(names.slice(0, 2)).toEqual(["تشکر", "تولد"]);
    expect(new Set(names).size).toBe(6);
    expect(names).toHaveLength(6);
  });
  it("fits the note field of an order (500 characters)", () => {
    for (const card of cardTexts([])) expect(card.text.length).toBeLessThan(200);
  });
});
