import type { Metadata } from "next";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import OrdersManager from "@/components/orders/OrdersManager";
import AbandonedCarts from "@/components/orders/AbandonedCarts";
import OrdersViewTabs from "@/components/orders/OrdersViewTabs";
import { requireUser } from "@/modules/auth/session";
import { ORDER_STATUSES, type OrderStatus } from "@store-builder/shared/modules/orders/orders";

export const metadata: Metadata = { title: "سفارش‌ها" };

export default async function OrdersPage({ params, searchParams }: { params: Promise<{ storeId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireUser();
  const { storeId } = await params;
  const q = await searchParams;
  const c = q.customer;
  // M2: the overview links here with ?status=PLACED (to confirm) or CONFIRMED (to ship); anything else is ignored.
  const initialStatus = ORDER_STATUSES.find((x) => x === q.status) as OrderStatus | undefined;
  const initialReview = q.review === "receipt" ? ("receipt" as const) : undefined;
  const customerId = typeof c === "string" && /^[a-z0-9]{1,64}$/.test(c) ? c : undefined;
  const view = q.view === "abandoned" ? ("abandoned" as const) : ("orders" as const);
  // the public base of uploaded images (product thumbnails in the carts); null when storage is not configured
  const base = (process.env.S3_PUBLIC_BASE_URL ?? "").trim().replace(/\/+$/, "");
  const mediaBase = /^https?:\/\/[^\s]+$/.test(base) ? base : null;
  return (
    <Box>
      <Typography variant="h6" component="h2" sx={{ fontWeight: 700, mb: 1 }}>سفارش‌ها</Typography>
      <Box sx={{ mb: 2 }}>
        <OrdersViewTabs storeId={storeId} view={view} />
      </Box>
      {view === "abandoned" ? (
        <AbandonedCarts storeId={storeId} mediaBase={mediaBase} />
      ) : (
        <OrdersManager storeId={storeId} customerId={customerId} initialStatus={initialStatus} initialReview={initialReview} />
      )}
    </Box>
  );
}
