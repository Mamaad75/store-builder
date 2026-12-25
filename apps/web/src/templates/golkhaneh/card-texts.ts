/** Words for the card that goes with a flower. Occasions a shop has among its categories come first, in the shop's own order. */
export interface CardText { name: string; match: RegExp; text: string }

const CARDS: readonly CardText[] = [
  { name: "تولد", match: /تولد/, text: "تولدت مبارک! امیدوارم امسال پر از روزهایی باشد که دلت بخواهد تکرار شوند." },
  { name: "عاشقانه", match: /عاشق|عشق|ولنتاین|سالگرد/, text: "این گل‌ها بهانه است؛ خواستم بدانی امروز هم به تو فکر می‌کنم." },
  { name: "تشکر", match: /تشکر|سپاس|قدردانی/, text: "ممنونم. کاری که کردی یادم می‌ماند." },
  { name: "خانهٔ نو", match: /خان[هۀ].{0,2} ?نو|منزل/, text: "خانهٔ نو مبارک! این هم اولین سبزی‌اش." },
  { name: "تبریک", match: /تبریک|موفقیت|افتتاح|عروسی/, text: "تبریک می‌گویم! خیلی خوشحالم که به چیزی که می‌خواستی رسیدی." },
  { name: "عیادت", match: /عیادت|بیمار/, text: "زود خوب شو؛ جایت پیش ما خالی است." },
];

/** The occasion a category name speaks of, if any. */
export const occasionOf = (category: string): CardText | undefined => CARDS.find((card) => card.match.test(category));

export function cardTexts(categories: readonly string[]): CardText[] {
  return [...new Set([...categories.flatMap((name) => occasionOf(name) ?? []), ...CARDS])];
}
