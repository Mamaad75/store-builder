import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import type { ShopperOrder } from "@/client/shop";
import OrderDetails from "./OrderDetails";

const at = "2026-03-01T10:00:00Z";
const order: ShopperOrder["order"] = {
  id: "example", number: 31, status: "SHIPPED", createdAt: at, customerId: null,
  address: { recipientName: "مشتری", phone: "", province: "tehran", city: "تهران", line: "", postalCode: "" },
  shipping: { name: "پست", kind: "FLAT", cost: 0 },
  paymentMethod: "COD", paymentGateway: null, paymentDeadline: null, payment: null,
  discountAmount: 0, discountCode: null, codFee: 0, installmentFee: 0,
  total: 120, subtotal: 120, itemCount: 1, note: "", trackingCode: "AB12345",
  items: [{ productId: "p", variantId: null, name: "کتاب", variantLabel: "", unitPrice: 120, quantity: 1, lineTotal: 120, weightGrams: null }],
  history: [{ from: "CONFIRMED", to: "SHIPPED", actor: "MERCHANT", note: "", at }],
};

function render(partial: Partial<ShopperOrder["order"]>) {
  const data = { storeOpen: false, order: { ...order, ...partial }, canCancel: false, canPay: false, transfer: null };
  return renderToStaticMarkup(<OrderDetails data={data} busy={false} error={null} cancel={() => {}} />);
}

it("keeps the carrier code and history available on a closed store", () => {
  const html = render({});
  expect(html).toContain('data-member="tracking"');
  expect(html).toContain("AB12345");
  expect(html).toContain("کپی کد رهگیری");
  expect(html).toContain(at);
  expect(html).not.toContain("لغو سفارش");
});

it("does not invent shipping events or a copy action for a cancelled order", () => {
  const html = render({ status: "CANCELLED", trackingCode: null, history: [
    { from: "PLACED", to: "CANCELLED", actor: "CUSTOMER", note: "", at },
  ] });
  expect(html).toContain("لغوشده");
  expect(html).not.toContain("ارسال‌شده");
  expect(html).not.toContain("کپی کد رهگیری");
});
