"use client";

import { useRouter } from "next/navigation";
import Box from "@mui/material/Box";
import AppTabs from "@/components/ui/AppTabs";
import { badgeText } from "@store-builder/shared/modules/orders/abandoned";
import { color, radius } from "@/theme/tokens";
import { ordersBadge, useStoreAttention } from "@/components/admin/StoreAttention";

export type OrdersView = "orders" | "abandoned";

/** Orders | abandoned carts, each with the count that needs the merchant (new orders and receipts; carts left in the last week). */
export default function OrdersViewTabs({ storeId, view }: { storeId: string; view: OrdersView }) {
  const router = useRouter();
  const { attention } = useStoreAttention();
  const base = `/dashboard/stores/${encodeURIComponent(storeId)}/orders`;
  const orders = ordersBadge(attention);
  const carts = attention?.abandonedCarts ?? 0;
  return (
    <AppTabs
      ariaLabel="بخش سفارش‌ها"
      value={view}
      onChange={(v) => router.push(v === "abandoned" ? `${base}?view=abandoned` : base)}
      items={[
        { value: "orders" as const, label: "سفارش‌ها", badge: <Pill n={orders} label="مورد تازه" /> },
        { value: "abandoned" as const, label: "سبدهای رها شده", badge: <Pill n={carts} label="سبد رها شده" /> },
      ]}
    />
  );
}

/** A red count pill (nothing when zero); the number is also given in words for screen readers through the visible digits. */
function Pill({ n, label }: { n: number; label: string }) {
  if (n <= 0) return null;
  return (
    <Box component="span" data-testid="tab-badge" title={`${n.toLocaleString("fa-IR")} ${label}`} sx={{ minWidth: 22, px: 0.75, borderRadius: `${radius.pill}px`, bgcolor: color.error, color: "#fff", fontSize: 12, fontWeight: 800, lineHeight: 1.7, textAlign: "center" }}>
      {badgeText(n)}
    </Box>
  );
}
