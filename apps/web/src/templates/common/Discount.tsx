import { discountOf } from "@store-builder/shared/lib/money";
import type { StorefrontProduct } from "@store-builder/shared/templates/storefront-data";
import s from "./discount.module.css";

/**
 * The price before discount, struck through, and the percent off, next to a price in every theme. Nothing when there is no discount (no
 * compare-at price, or it is no longer above the price). Inline only (spans), so it fits inside any paragraph or table cell. Screen readers
 * hear "قیمت قبل از تخفیف: … تومان، …٪ تخفیف".
 */
export function Discount({ price, compareAt, className }: { price: number; compareAt: number | null | undefined; className?: string }) {
  const d = discountOf(price, compareAt);
  if (!d) return null;
  return (
    <span className={className ? `${s.discount} ${className}` : s.discount} data-testid="price-discount">
      <span className={s.visuallyHidden}>قیمت قبل از تخفیف: </span>
      <del className={s.old}>{d.compareAt.toLocaleString("fa-IR")} تومان</del>
      <span className={s.badge}>{d.percent.toLocaleString("fa-IR")}٪ تخفیف</span>
    </span>
  );
}

/** The discount of a product card or page (with variants: that of the lowest-priced variant, the price shown). */
export function ProductDiscount({ product, className }: { product: StorefrontProduct; className?: string }) {
  const shown = product.variants.length ? product.variants.reduce((a, b) => (b.price < a.price ? b : a)) : product;
  if (!product.deal) return <Discount price={shown.price} compareAt={shown.compareAtPrice} className={className} />;
  // a running flash deal: the same struck price and percent, and a "شگفت‌انگیز" tag (the countdown is on the deals page and the top bar)
  return (
    <>
      <Discount price={shown.price} compareAt={shown.compareAtPrice} className={className} />
      <span className={s.deal} data-testid="deal-tag" title={product.deal.title}>
        شگفت‌انگیز
      </span>
    </>
  );
}
