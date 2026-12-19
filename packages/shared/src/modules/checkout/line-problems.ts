// Zod-free, so the storefront mini cart (on every page) does not ship the validation library to shoppers. Re-exported by checkout.ts.
/** Why a cart line cannot be bought right now (the line stays in the cart; the shopper decides). */
export const LINE_PROBLEMS = ["unavailable", "choose_variant", "out_of_stock", "not_enough_stock"] as const;
export type LineProblem = (typeof LINE_PROBLEMS)[number];
export const LINE_PROBLEM_MESSAGES: Readonly<Record<LineProblem, string>> = {
  unavailable: "این کالا دیگر فروخته نمی‌شود.",
  choose_variant: "این کالا چند نوع دارد؛ نوع آن را انتخاب کنید.",
  out_of_stock: "این کالا ناموجود است.",
  not_enough_stock: "موجودی این کالا کمتر از تعداد انتخاب‌شده است.",
};
