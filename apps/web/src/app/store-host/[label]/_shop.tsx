import { variantKey, variantWidthsFor } from "@store-builder/shared/lib/storage/variants";
import type { RenderContext } from "@/templates/types";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { buildView } from "@/templates/engine/view";
import AnnouncementBar from "@/templates/common/AnnouncementBar";
import InfoLinks from "@/templates/common/InfoLinks";
import { hostNamesLabel, loadPublicStore, safeMediaUrl } from "./_public";

/** Shop pages (cart, checkout, order) are personal: never indexed, never cached. */
export const shopMetadata = (title: string): Metadata => ({ title, robots: { index: false, follow: false } });

/**
 * The cart, checkout and order pages of a LIVE store (phases 3.3/3.4), inside the store's own theme chrome: the theme's Layout (header,
 * menu, footer) around a shop component. The same host check and published-store loader as every public route; every unavailable case
 * is the same neutral 404. The shop components talk to /api/shop/* on this host from the browser.
 */
export async function ShopPage({ params, children, orderAccess = false }: { params: Promise<{ label: string }>; children: ReactNode | ((ctx: RenderContext | null) => ReactNode); orderAccess?: boolean }) {
  const { label } = await params;
  if (!(await hostNamesLabel(label))) notFound();
  const store = await loadPublicStore(label);
  // ADR 0003 (D1): order pages (order links, my orders, payment return) work on an offline store too, in a plain neutral frame; the API
  // decides whether the order exists. Nothing about why the store is offline is shown.
  if (!store && orderAccess) return <OfflineFrame>{typeof children === "function" ? children(null) : children}</OfflineFrame>;
  if (!store) notFound();
  const view = buildView(store.data, { basePath: "", segments: [], mediaUrl: safeMediaUrl });
  if (view.status !== "ok") notFound();
  const { Layout } = view.template;
  const ctx = { ...view.ctx, commerce: true };
  const content = typeof children === "function" ? children(ctx) : children;
  return (
    <>
      <AnnouncementBar ctx={ctx} />
      <Layout ctx={ctx}>{content}<InfoLinks ctx={ctx} /></Layout>
    </>
  );
}

/** The frame of order pages when the store's own theme is not available (unpublished or suspended store). */
function OfflineFrame({ children }: { children: ReactNode }) {
  return <main style={{ maxWidth: 960, margin: "0 auto", padding: "24px 16px", fontFamily: "Vazirmatn, Tahoma, sans-serif" }}>{children}</main>;
}

export function productPhotos(ctx: RenderContext | null) {
  const photos: Record<string, string> = {};
  if (!ctx) return photos;
  for (const { image } of ctx.data.products) {
    if (!image) continue;
    const width = image.variants && variantWidthsFor(image.width)[0];
    const url = ctx.mediaUrl(width ? variantKey(image.key, width) : image.key);
    if (url) photos[image.key] = url;
  }
  return photos;
}
