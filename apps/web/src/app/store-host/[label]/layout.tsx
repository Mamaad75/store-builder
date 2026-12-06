import type { Metadata } from "next";
import type { ReactNode } from "react";
import { getAppEnv } from "@/lib/env";
import VisitBeacon from "@/components/shop/VisitBeacon";

/**
 * Torob (and other shopping search engines) recognise the platform's stores by this tag: `<meta name="generator" content="onyshop.ir">`
 * (the platform's root domain, without a port). Required by Torob to fetch every store's products from its product API.
 */
export function generateMetadata(): Metadata {
  const root = getAppEnv().APP_ROOT_DOMAIN.replace(/:\d+$/, "");
  return root ? { generator: root } : {};
}

/** Every page of a store's own host (storefront, cart, checkout, orders) counts one anonymous view for the merchant's charts. */
export default function StoreHostLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <VisitBeacon />
    </>
  );
}
