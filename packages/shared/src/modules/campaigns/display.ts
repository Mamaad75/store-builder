/**
 * The display pieces of campaigns (occasion colours, prize wording) without zod, so the storefront's wheel button and deal bar do not
 * ship the validation library to every shopper's browser (Lighthouse "unused JavaScript"). Re-exported by campaigns.ts.
 */
export const OCCASIONS = ["YALDA", "BLACK_FRIDAY", "NOWRUZ", "GENERAL"] as const;
export type Occasion = (typeof OCCASIONS)[number];
export const OCCASION_INFO: Readonly<Record<Occasion, { label: string; title: string; bg: string; fg: string; accent: string }>> = {
  YALDA: { label: "شب یلدا", title: "پیشنهاد شگفت‌انگیز یلدا", bg: "#7f1d1d", fg: "#ffffff", accent: "#fca5a5" },
  BLACK_FRIDAY: { label: "بلک فرایدی", title: "حراج بلک فرایدی", bg: "#111111", fg: "#ffffff", accent: "#facc15" },
  NOWRUZ: { label: "عید نوروز", title: "پیشنهاد ویژهٔ نوروز", bg: "#14532d", fg: "#ffffff", accent: "#86efac" },
  GENERAL: { label: "عمومی", title: "پیشنهاد شگفت‌انگیز", bg: "#be123c", fg: "#ffffff", accent: "#fecdd3" },
};

export const WHEEL_PRIZES = ["PERCENT", "FIXED", "FREE_SHIPPING", "NONE"] as const;
export type WheelPrize = (typeof WHEEL_PRIZES)[number];

export function prizeText(prize: WheelPrize, value: number): string {
  if (prize === "PERCENT") return `${value.toLocaleString("fa-IR")}٪ تخفیف`;
  if (prize === "FIXED") return `${value.toLocaleString("fa-IR")} تومان تخفیف`;
  if (prize === "FREE_SHIPPING") return "ارسال رایگان";
  return "این بار پوچ";
}
