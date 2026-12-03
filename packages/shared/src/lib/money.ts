import { digitsToAscii } from "./text.js";

export const MAX_PRICE_TOMAN = 1_000_000_000;

/** `۱۲٬۵۰۰ تومان` (Persian digits, thousands separators, explicit unit). The database stores only the integer. */
export function formatToman(amount: number): string {
  return `${amount.toLocaleString("fa-IR")} تومان`;
}

export function formatNumberFa(n: number): string {
  return n.toLocaleString("fa-IR");
}

/**
 * Parses a user-typed integer: accepts Persian/Arabic digits and thousands separators
 * (`,` `٬` `،` spaces). Anything else (decimals, letters, signs) yields NaN.
 */
export function parseIntegerInput(input: string): number {
  const cleaned = digitsToAscii(input).replace(/[,٬،\s]/g, "");
  if (!/^\d{1,15}$/.test(cleaned)) return Number.NaN;
  return Number(cleaned);
}

/**
 * The discount a shopper sees: the price before discount and the whole percent off, or null when there is none (no compare-at price,
 * or it is not higher than the price, e.g. after a price change or a linked price moved). Percent is at least 1.
 */
export function discountOf(price: number, compareAtPrice: number | null | undefined): { compareAt: number; percent: number } | null {
  if (compareAtPrice == null || !(compareAtPrice > price) || compareAtPrice <= 0) return null;
  return { compareAt: compareAtPrice, percent: Math.max(1, Math.round(((compareAtPrice - price) / compareAtPrice) * 100)) };
}
