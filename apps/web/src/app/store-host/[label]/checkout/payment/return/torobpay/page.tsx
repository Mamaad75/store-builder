import PaymentReturn from "@/components/shop/PaymentReturn";
import { ShopPage, shopMetadata } from "../../../../_shop";

export const dynamic = "force-dynamic";
export const metadata = { ...shopMetadata("نتیجه‌ی پرداخت"), referrer: "no-referrer" as const };

/**
 * Torob Pay's return. Torob Pay POSTs a form here (transactionId, state OK|FAILED, amount); the store's proxy answers that POST with a
 * redirect to this page carrying ?transactionId=...&state=... Only those two are forwarded to the server, which verifies the payment.
 */
export default async function TorobPayReturnPage({ params, searchParams }: { params: Promise<{ label: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
  const state = one(q.state);
  return (
    <ShopPage params={params} orderAccess>
      <PaymentReturn gateway="TOROBPAY" authority={one(q.transactionId)} status={state === "OK" ? "OK" : state === "FAILED" ? "NOK" : ""} />
    </ShopPage>
  );
}
