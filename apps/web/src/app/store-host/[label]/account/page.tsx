import { Art } from "@/templates/kit/primitives";
import AccountView from "@/components/shop/AccountView";
import { ShopPage, shopMetadata } from "../_shop";

export const dynamic = "force-dynamic";
export const metadata = shopMetadata("حساب کاربری");

export default function AccountPage({ params }: { params: Promise<{ label: string }> }) {
  return (
    <ShopPage params={params} orderAccess>
      {(ctx) => {
        const product = ctx?.data.products.find((item) => item.image);
        return <AccountView storeName={ctx?.data.store.name} cover={ctx && product ? <Art ctx={ctx} product={product} /> : null} />;
      }}
    </ShopPage>
  );
}
