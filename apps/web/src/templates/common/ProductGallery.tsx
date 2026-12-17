import { imgSet } from "@store-builder/shared/templates/engine/listing";
import { srcSetFor } from "@store-builder/shared/lib/storage/variants";
import type { StorefrontProduct } from "@store-builder/shared/templates/storefront-data";
import type { RenderContext } from "../types";
import ProductGalleryView, { type GalleryImage } from "./ProductGalleryView";

/**
 * A product's images as a gallery: the main image large, every image as a thumbnail in one horizontal row; choosing a thumbnail (or the
 * arrows, a swipe or the arrow keys) shows it large. The addresses are built here on the server; the view only switches between them.
 * With one image it is just that image; with none, nothing (the theme shows its own placeholder).
 */
export function ProductGallery({ ctx, product, className }: { ctx: RenderContext; product: StorefrontProduct; className?: string }) {
  const refs = [product.image, ...(product.gallery ?? [])].filter((r): r is NonNullable<typeof r> => Boolean(r));
  const images: GalleryImage[] = refs.flatMap((ref, i) => {
    const src = ctx.mediaUrl(ref.key);
    if (!src) return [];
    const large = imgSet(ctx, ref, "large");
    return [{ src, srcSet: large.srcSet, sizes: large.sizes, thumbSrcSet: srcSetFor(ref, ctx.mediaUrl) ?? undefined, width: ref.width, height: ref.height, alt: i === 0 ? product.name : `${product.name} — تصویر ${(i + 1).toLocaleString("fa-IR")}` }];
  });
  if (images.length === 0) return null;
  return <ProductGalleryView images={images} name={product.name} className={className} />;
}
