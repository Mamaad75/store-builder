"use client";

import { updateProduct } from "@/client/api";
import { refresh } from "@/client/nav";
import { failText } from "@/components/orders/labels";
import InlineEditCell from "@/components/ui/InlineEditCell";
import { MAX_PRICE_TOMAN, formatToman } from "@store-builder/shared/lib/money";
import { parseScaled } from "./price-link-form";

type Field = "price" | "stockQuantity";
const LABEL: Record<Field, string> = { price: "قیمت", stockQuantity: "موجودی" };

/**
 * One number of a product that can be changed right in the list (price in toman, or stock), on the shared inline-edit cell. Only the
 * changed field is sent. When something else owns the number (variants, a price linked to the dollar or gold) there is no pencil, only
 * the reason. The API checks everything again.
 */
export default function QuickEdit({ storeId, productId, productName, field, value, lockedReason }: { storeId: string; productId: string; productName: string; field: Field; value: number; lockedReason?: string }) {
  return (
    <InlineEditCell
      display={field === "price" ? formatToman(value) : value.toLocaleString("fa-IR")}
      initial={String(value)}
      label={`${LABEL[field]} «${productName}»`}
      numeric
      inputWidth={field === "price" ? 140 : 90}
      lockedReason={lockedReason}
      lockedTestId={`locked-${field}`}
      onSave={async (draft) => {
        const n = parseScaled(draft, 0);
        if (n === null || (field === "price" && n > MAX_PRICE_TOMAN)) return field === "price" ? "قیمت را به تومان و به‌صورت عدد صحیح وارد کنید." : "موجودی را به‌صورت عدد صحیح وارد کنید.";
        if (n === value) return null;
        try {
          await updateProduct(storeId, productId, { [field]: n });
          refresh();
          return null;
        } catch (e) {
          return failText(e);
        }
      }}
    />
  );
}
