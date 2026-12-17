import type { Metadata } from "next";
import type { ReactNode } from "react";
import { getAppEnv } from "@/lib/env";
import { loadPublicStore } from "./_public";
import VisitBeacon from "@/components/shop/VisitBeacon";
import WheelLauncher from "@/components/shop/WheelLauncher";

/**
 * Torob recognises the platform's stores by `<meta name="generator" content="onyshop.ir">` (the platform's root domain, without a port)
 * and then reads the store's products. Only on a store whose merchant connected Torob on «کانال‌های فروش»: nothing is automatic.
 */
export async function generateMetadata({ params }: { params: Promise<{ label: string }> }): Promise<Metadata> {
  const { label } = await params;
  const store = await loadPublicStore(label).catch(() => null);
  if (!store) return {};
  const meta: Metadata = {};
  // eNamad's domain-ownership check reads <meta name="enamad" content="…"> on the home page (the value was validated on save).
  if (store.data.store.enamadVerify) meta.other = { enamad: store.data.store.enamadVerify };
  if (!store.channels.includes("torob")) return meta;
  const root = getAppEnv().APP_ROOT_DOMAIN.replace(/:\d+$/, "");
  return root ? { ...meta, generator: root } : meta;
}

/**
 * Every page of a store's own host (storefront, cart, checkout, orders) counts one anonymous view for the merchant's charts, and shows the
 * store's prize wheel button when it has an open wheel.
 */
export default function StoreHostLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <VisitBeacon />
      <WheelLauncher />
    </>
  );
}
