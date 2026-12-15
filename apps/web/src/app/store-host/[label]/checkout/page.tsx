import { randomBytes } from "node:crypto";
import CheckoutForm from "@/components/shop/CheckoutForm";
import { ShopPage, shopMetadata, productPhotos } from "../_shop";

export const dynamic = "force-dynamic";
export const metadata = shopMetadata("تکمیل خرید");

export default function CheckoutPage({ params }: { params: Promise<{ label: string }> }) {
  // One key per checkout page: sending the order twice (double click, retry) returns the same order instead of a second one.
  const requestKey = randomBytes(18).toString("base64url");
  return (
    <ShopPage params={params}>
      {(ctx) => <CheckoutForm requestKey={requestKey} photos={productPhotos(ctx)} />}
    </ShopPage>
  );
}
