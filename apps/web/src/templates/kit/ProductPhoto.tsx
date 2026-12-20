import { ProductGallery } from "../common/ProductGallery";
import type { ReactNode } from "react";
import type { StorefrontProduct } from "@store-builder/shared/templates/storefront-data";
import type { RenderContext } from "../types";
import { GalleryStrip } from "../common/GalleryStrip";
import { Icon } from "./icons";
import s from "./photo.module.css";

export function ProductPhoto({ ctx, product, children }: {
  ctx: RenderContext;
  product: StorefrontProduct;
  children: ReactNode;
}) {
  const url = product.image && ctx.mediaUrl(product.image.key);
  return <>
    {children}
    {url && <>
      <button type="button" className={s.zoom} popoverTarget="product-photo" aria-label="بزرگ‌نمایی تصویر محصول">
        <Icon name="search" size={20} />
      </button>
      <div id="product-photo" popover="auto" className={s.viewer} role="dialog" aria-label={product.name}>
        <button type="button" popoverTarget="product-photo" popoverTargetAction="hide">بستن تصویر</button>
        {ctx.data.template.version === 4 && product.gallery?.length ? <ProductGallery ctx={ctx} product={product} /> : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={product.name} loading="lazy" decoding="async" />
        )}
      </div>
    </>}
    <GalleryStrip ctx={ctx} product={product} />
  </>;
}
