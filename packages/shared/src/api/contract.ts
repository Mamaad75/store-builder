import { z } from "zod";
import { restoreStoreSchema, suspendStoreSchema } from "../modules/platform/suspension.js";
import type { Permission } from "../modules/access/permissions.js";
import { inviteSchema, roleSchema } from "../modules/access/schemas.js";
import { changePasswordSchema, loginSchema, recoverAccountSchema, registerSchema } from "../modules/auth/schemas.js";
import { createInviteSchema, recoveryRequestSchema } from "../modules/platform/pilot.js";
import { createCategorySchema, deleteCategoryOptionsSchema, updateCategorySchema } from "../modules/categories/schemas.js";
import { createProductSchema, statusSchema, updateProductSchema } from "../modules/products/schemas.js";
import { importBatchSchema } from "../modules/products/import.js";
import { secretValueSchema } from "../modules/secrets/schemas.js";
import { replaceVariantsSchema } from "../modules/inventory/variants.js";
import { addressInputSchema, cartLineInputSchema, checkoutQuoteSchema, replaceShippingMethodsSchema } from "../modules/checkout/checkout.js";
import { customerLoginSchema, customerRegisterSchema } from "../modules/customers/schemas.js";
import { orderExportQuerySchema, orderListQuerySchema, orderTransitionSchema, placeOrderSchema, setTrackingSchema, torobPayOptionsSchema, verifyPaymentSchema } from "../modules/orders/orders.js";
import { createTicketSchema, ticketListQuerySchema, ticketReplySchema, ticketStatusSchema } from "../modules/support/tickets.js";
import { addCustomDomainSchema } from "../modules/domains/custom-domain.js";
import { reviewListQuerySchema, reviewReplySchema, reviewStatusSchema, submitReviewSchema, publicReviewsQuerySchema } from "../modules/reviews/reviews.js";
import { postInputSchema } from "../modules/blog/blog.js";
import { payPlanSchema, planInputSchema, purchaseInputSchema, redeemReferralSchema, topupSchema, verifyPlatformPaymentSchema, walletAdjustSchema } from "../modules/billing/billing.js";
import { accountListQuerySchema, platformActivityQuerySchema } from "../modules/platform/insights.js";
import { storeSmsSettingsSchema } from "../modules/notifications/order-sms.js";
import { discountInputSchema } from "../modules/discounts/discounts.js";
import { campaignInputSchema, wheelInputSchema } from "../modules/campaigns/campaigns.js";
import { replaceBankCardsSchema, reviewReceiptSchema } from "../modules/orders/card-transfer.js";
import { RATE_CODES, priceLinkInputSchema } from "../modules/pricing/pricing.js";
import { createStoreSchema, switchThemeSchema, updateBusinessCategorySchema, updateStoreSchema } from "../modules/stores/schemas.js";
import * as S from "./schemas.js";

/**
 * The API contract (phase 2.5, D25-1): every route the API serves, described once. The OpenAPI document is generated from this list
 * (`pnpm --filter @store-builder/api openapi`), and an API test compares it with the routes Nest really registers (method, path,
 * permission, status), so a route cannot exist without being documented, or be documented with the wrong permission.
 * `path` is the HANDLER path; the v1 path is derived from it (`api/routing.ts`). Bodies reuse the validators the API runs wherever a
 * whole-body schema exists; bodies the services parse field by field are described by `doc`-marked schemas.
 */
export type HttpMethod = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
export interface RouteSpec {
  method: HttpMethod;
  path: string;
  summary: string;
  /** "session" = a signed-in user (cookie); "public" = anyone. */
  auth: "session" | "public";
  /** Store permission required (store routes); the access guard returns 404 to non-members and 403 to members without it. */
  permission?: Permission;
  /** Platform operators only (SUPER_ADMIN, checked in the database on every request). */
  platform?: true;
  status: number;
  body?: z.ZodType | "image";
  /** true when the body schema documents fields the service validates one by one (not the very object the API runs). */
  bodyDoc?: true;
  query?: z.ZodType;
  /** Success body; absent = no body (204) or (see `untyped`) not yet described. */
  response?: z.ZodType;
  /** Response not described yet. The list is pinned by a test: it may only shrink. */
  untyped?: true;
  /** The success body is a file (not JSON): its media type, e.g. "text/csv". */
  download?: string;
}

const rev = z.number().int().min(1).describe("the page revision the edit was based on (optimistic concurrency)");
const doc = (shape: z.ZodRawShape) => z.object(shape);
const id = z.object({ id: z.string() });
const raw = "image" as const;

const r = (method: HttpMethod, path: string, summary: string, o: Omit<RouteSpec, "method" | "path" | "summary" | "auth" | "status"> & { auth?: RouteSpec["auth"]; status?: number } = {}): RouteSpec => ({
  method,
  path,
  summary,
  auth: o.auth ?? "session",
  status: o.status ?? (method === "POST" ? 201 : 200),
  ...o,
});
const st = (rest: string) => `/api/stores/:storeId${rest}`;

export const ROUTES: readonly RouteSpec[] = [
  // ---- operations (unversioned)
  r("GET", "/api/health", "Liveness", { auth: "public", response: z.object({ status: z.literal("ok") }) }),
  r("GET", "/api/ready", "Readiness (database, storage)", { auth: "public", untyped: true }),

  // ---- auth
  r("POST", "/api/auth/register", "Create an account", { auth: "public", status: 201, body: registerSchema, response: z.object({ ok: z.literal(true) }) }),
  r("POST", "/api/auth/login", "Sign in (sets the session cookie)", { auth: "public", status: 200, body: loginSchema, response: z.object({ user: S.sessionUserDto }) }),
  r("POST", "/api/auth/logout", "Sign out of this session", { status: 204 }),
  r("POST", "/api/auth/logout-all", "Sign out of every session", { status: 204 }),
  r("GET", "/api/auth/me", "The signed-in user", { response: z.object({ user: S.sessionUserDto }) }),
  r("POST", "/api/auth/change-password", "Change the password (other sessions end)", { status: 204, body: changePasswordSchema }),
  // MVP item 2: invite-only registration and account recovery by platform support
  r("GET", "/api/auth/registration", "Whether sign-up needs an invitation code", { auth: "public", response: z.object({ mode: z.enum(["invite", "open"]) }) }),
  r("POST", "/api/auth/recover", "Set a new password with a recovery link from platform support (single use, 24 h; every session ends)", { auth: "public", status: 204, body: recoverAccountSchema }),
  r("GET", "/api/auth/notices", "Account notices for the signed-in user (a recovery by platform support in the last 30 days)", { response: z.object({ recoveredAt: z.string().nullable() }) }),

  // ---- me
  r("GET", "/api/me/invitations", "My pending staff invitations", { response: z.array(S.myInvitationDto) }),
  r("POST", "/api/me/invitations/:invitationId/accept", "Accept an invitation", { status: 200, response: z.object({ storeId: z.string() }) }),
  r("POST", "/api/me/invitations/:invitationId/decline", "Decline an invitation", { status: 204 }),
  r("POST", "/api/me/memberships/:membershipStoreId/leave", "Leave a store I work for", { status: 204 }),
  r("GET", "/api/me/shared-stores", "Stores I work for as staff", { response: z.array(S.sharedStoreDto) }),

  // ---- storefront (shoppers)
  r("GET", "/api/public/stores/:label", "A published store by its subdomain label", { auth: "public", response: S.publicStoreDto }),
  r("GET", "/api/public/stores/:label/product-redirect", "Where an old product slug moved to", { auth: "public", query: z.object({ slug: z.string().min(1).max(200) }), response: z.object({ to: z.string() }) }),

  // ---- admin: stores
  r("GET", "/api/stores", "My stores", { response: z.array(S.storeDto) }),
  r("POST", "/api/stores", "Create a store", { status: 201, body: createStoreSchema, response: id }),
  r("GET", "/api/stores/templates", "Themes offered for a new store", { response: z.array(S.templateOptionDto) }),
  r("GET", "/api/stores/onboarding", "Setup progress of my stores", { response: z.array(S.onboardingFactDto) }),
  r("GET", st(""), "A store", { permission: "store.view", response: S.storeDto }),
  r("PATCH", st(""), "Update store settings", { permission: "store.settings", body: updateStoreSchema, response: S.storeDto }),
  r("PATCH", st("/business-category"), "Change the business category", { permission: "store.settings", body: updateBusinessCategorySchema, response: z.object({ businessCategory: z.string(), changed: z.boolean() }) }),
  r("POST", st("/delete"), "Delete the store (owner)", { permission: "store.delete", status: 204, body: doc({ confirmName: z.string().describe("the store's name, typed again") }), bodyDoc: true }),
  r("GET", st("/themes"), "Themes the store can switch to", { permission: "store.view", untyped: true }),
  r("GET", st("/themes/:key/report"), "What a theme switch would change", { permission: "store.view", untyped: true }),
  r("POST", st("/themes/switch"), "Switch the theme", { permission: "theme.switch", status: 200, body: switchThemeSchema, untyped: true }),
  r("GET", st("/preview"), "Draft storefront data for the preview", { permission: "store.view", query: z.object({ theme: z.string().max(40).optional().describe("candidate theme key") }), response: S.draftPreviewDto }),
  r("POST", st("/logo"), "Upload the logo (raw image bytes)", { permission: "store.settings", status: 200, body: raw, untyped: true }),
  r("POST", st("/logo/delete"), "Remove the logo", { permission: "store.settings", status: 204 }),

  // ---- admin: catalog
  r("GET", st("/categories"), "Categories", { permission: "store.view", response: z.array(S.categoryDto) }),
  r("POST", st("/categories"), "Create a category", { permission: "catalog.write", status: 201, body: createCategorySchema, response: id }),
  r("PATCH", st("/categories/:categoryId"), "Rename a category", { permission: "catalog.write", body: updateCategorySchema }),
  r("POST", st("/categories/:categoryId/delete"), "Delete a category", { permission: "catalog.write", status: 200, body: deleteCategoryOptionsSchema, untyped: true }),
  r("GET", st("/products"), "Products (v1: keyset pages)", {
    permission: "store.view",
    query: z.object({
      q: z.string().max(100).optional(),
      category: z.string().max(64).optional(),
      status: z.enum(["DRAFT", "ACTIVE", "ARCHIVED"]).optional(),
      limit: z.number().int().min(1).max(100).optional(),
      cursor: z.string().max(200).optional().describe("nextCursor of the previous page"),
    }),
    response: S.productCursorListDto,
  }),
  r("GET", st("/channels"), "The store's sales channels (Torob first; others coming) with connection state and readiness", { permission: "store.view", response: S.channelsDto }),
  r("POST", st("/channels/:channel/connect"), "Connect a sales channel (nothing is sent to it before)", { permission: "store.settings", status: 200, response: S.channelsDto }),
  r("POST", st("/channels/:channel/disconnect"), "Disconnect a sales channel (its feed answers nothing any more)", { permission: "store.settings", status: 200, response: S.channelsDto }),
  r("POST", st("/products/import"), "Import products from a spreadsheet: one batch of mapped rows (create, or update the product of the same name)", { permission: "catalog.write", status: 200, body: importBatchSchema, response: S.productImportResultDto }),
  r("POST", st("/products"), "Create a product (as draft)", { permission: "catalog.write", status: 201, body: createProductSchema, response: S.productDto }),
  r("GET", st("/products/:productId"), "A product", { permission: "store.view", response: S.productDto }),
  r("PATCH", st("/products/:productId"), "Update a product", { permission: "catalog.write", body: updateProductSchema, response: S.productDto }),
  r("POST", st("/products/:productId/status"), "Change a product's status", { permission: "catalog.write", status: 200, body: doc({ status: statusSchema }), bodyDoc: true, response: S.productDto }),
  r("POST", st("/products/:productId/delete"), "Delete a product", { permission: "catalog.write", status: 204 }),
  r("POST", st("/products/:productId/image"), "Upload the product image (raw image bytes)", { permission: "media.write", status: 200, body: raw, untyped: true }),
  r("POST", st("/products/:productId/gallery"), "Add an image to the product's gallery (raw image bytes): its own image when it has none, otherwise the next extra (six images in all)", { permission: "media.write", status: 200, body: raw, response: S.mediaUploadDto }),
  r("POST", st("/products/:productId/gallery/:mediaId/delete"), "Remove one of the product's extra gallery images", { permission: "media.write", status: 204 }),
  r("POST", st("/products/:productId/gallery/:mediaId/primary"), "Make an extra gallery image the product's own image (the old one takes its place)", { permission: "media.write", status: 204 }),
  r("POST", st("/products/:productId/image/delete"), "Remove the product image", { permission: "media.write", status: 204 }),
  r("GET", st("/products/:productId/variants"), "Variants of a product", { permission: "store.view", response: z.array(S.variantDto) }),
  // ---- phase 3.2b: prices linked to the dollar or gold
  r("GET", st("/rates"), "Current dollar and 18k gold rates (toman)", { permission: "store.view", response: S.currentRatesDto }),
  r("GET", st("/products/:productId/price-links"), "Price links of a product and its variants", { permission: "store.view", response: z.array(S.priceLinkDto) }),
  r("PUT", st("/products/:productId/price-link"), "Link the price of a product (or one variant) to the dollar or gold (changes the live price: needs publish)", { permission: "publish", body: doc({ variantId: z.string().nullable().optional().describe("the variant, for a product with variants"), link: priceLinkInputSchema }), bodyDoc: true, response: S.priceLinkDto }),
  r("POST", st("/products/:productId/price-link/delete"), "Remove a price link (the price stays at its last value)", { permission: "publish", status: 204, body: doc({ variantId: z.string().nullable().optional() }), bodyDoc: true }),
  r("PUT", st("/products/:productId/variants"), "Replace the variant set (price and stock of the product follow it)", { permission: "catalog.write", body: replaceVariantsSchema, response: z.array(S.variantDto) }),

  // ---- admin: pages
  r("GET", st("/pages"), "Pages", { permission: "store.view", response: z.object({ supported: z.boolean(), pages: z.array(S.pageSummaryDto) }) }),
  r("GET", st("/pages/:pageType"), "The editor view of a page", { permission: "store.view", response: S.pageEditorViewDto }),
  r("POST", st("/pages/:pageType/sections"), "Add a section", { permission: "pages.write", status: 200, body: doc({ type: z.string().max(80), expectedRevision: rev }), bodyDoc: true, response: S.editResultDto }),
  r("PATCH", st("/pages/:pageType/sections/:sectionId"), "Edit a section's props", { permission: "pages.write", body: doc({ props: z.record(z.string(), z.unknown()), expectedRevision: rev }), bodyDoc: true, response: S.editResultDto }),
  r("POST", st("/pages/:pageType/sections/:sectionId/delete"), "Remove a section", { permission: "pages.write", status: 200, body: doc({ expectedRevision: rev }), bodyDoc: true, response: S.editResultDto }),
  r("POST", st("/pages/:pageType/sections/:sectionId/delete-dormant"), "Remove a dormant section", { permission: "pages.write", status: 200, body: doc({ expectedRevision: rev }), bodyDoc: true, response: S.editResultDto }),
  r("POST", st("/pages/:pageType/sections/:sectionId/move"), "Move a section", { permission: "pages.write", status: 200, body: doc({ direction: z.enum(["up", "down"]), expectedRevision: rev }), bodyDoc: true, response: S.editResultDto }),
  r("POST", st("/pages/:pageType/sections/:sectionId/image"), "Upload a section image (raw image bytes)", { permission: "pages.write", status: 200, body: raw, query: z.object({ expectedRevision: rev }), untyped: true }),
  r("POST", st("/pages/:pageType/sections/:sectionId/image/delete"), "Remove a section image", { permission: "pages.write", status: 200, body: doc({ expectedRevision: rev }), bodyDoc: true, response: S.editResultDto }),
  r("POST", st("/pages/:pageType/visibility"), "Show or hide a page", { permission: "pages.write", status: 200, body: doc({ visible: z.boolean(), expectedRevision: rev }), bodyDoc: true, response: S.editResultDto }),
  r("POST", st("/pages/:pageType/recover"), "Reset a broken page to the theme's default", { permission: "pages.write", status: 200, body: doc({ expectedRevision: rev }), bodyDoc: true, response: S.editResultDto }),

  // ---- admin: publishing
  r("GET", st("/publish"), "Publish state", { permission: "store.view", response: S.publishStateDto }),
  r("POST", st("/publish"), "Publish the draft", { permission: "publish", status: 200, body: doc({ expectedDraftRevision: z.number().int().min(1) }), bodyDoc: true, response: S.publishResultDto }),
  r("POST", st("/unpublish"), "Take the store offline", { permission: "publish", status: 204 }),
  r("GET", st("/versions"), "Published versions", { permission: "store.view", response: z.array(S.versionDto) }),
  r("POST", st("/versions/live"), "Roll back or re-publish a version", { permission: "publish", status: 200, body: doc({ versionNumber: z.number().int().min(1), mode: z.enum(["rollback", "republish"]).optional() }), bodyDoc: true, response: z.object({ number: z.number() }) }),
  r("GET", st("/subdomain"), "Subdomain state", { permission: "store.view", response: S.subdomainStateDto }),
  r("POST", st("/subdomain"), "Claim or change the subdomain", { permission: "domain.manage", status: 200, body: doc({ label: z.string().max(63), confirmChange: z.boolean().optional() }), bodyDoc: true, response: z.object({ label: z.string(), changed: z.boolean() }) }),

  // ---- admin: staff and audit (2.3), secrets (2.4)
  r("GET", st("/access"), "My role in this store and what it may do (the dashboard shows only the pages a role can use)", { permission: "store.view", response: S.storeAccessDto }),
  r("GET", st("/team"), "Members and pending invitations", { permission: "members.manage", response: S.teamDto }),
  r("POST", st("/team/invitations"), "Invite an existing account", { permission: "members.manage", status: 201, body: inviteSchema, response: id }),
  r("POST", st("/team/invitations/:invitationId/cancel"), "Cancel an invitation", { permission: "members.manage", status: 204 }),
  r("PATCH", st("/team/members/:userId"), "Change a member's role", { permission: "members.manage", status: 204, body: roleSchema }),
  r("POST", st("/team/members/:userId/remove"), "Remove a member", { permission: "members.manage", status: 204 }),
  r("GET", st("/audit"), "Audit log, newest first", { permission: "audit.view", query: z.object({ before: z.string().optional().describe("createdAt of the last row seen"), limit: z.number().int().min(1).max(100).optional() }), response: z.array(S.auditEventDto) }),
  r("GET", st("/secrets"), "Secret names and masked hints (never values)", { permission: "secrets.manage", response: S.secretListDto }),
  r("PUT", st("/secrets/:name"), "Set a secret (write-only)", { permission: "secrets.manage", status: 204, body: secretValueSchema }),
  r("POST", st("/secrets/:name/delete"), "Delete a secret", { permission: "secrets.manage", status: 204 }),

  // ---- phase 3.1: customers (shoppers sign in on the store's own host; SMS sign-in is off until configured)
  r("GET", "/api/public/stores/:label/customer/status", "Whether SMS sign-in is available", { auth: "public", response: z.object({ otpEnabled: z.boolean() }) }),
  r("POST", "/api/public/stores/:label/customer/otp/request", "Send a sign-in code by SMS (503 while SMS sign-in is off)", { auth: "public", status: 200, body: doc({ phone: z.string().max(40).describe("Iranian mobile, e.g. 09123456789") }), bodyDoc: true, response: S.otpRequestedDto }),
  r("POST", "/api/public/stores/:label/customer/otp/verify", "Sign in with the code (sets the customer cookie)", { auth: "public", status: 200, body: doc({ phone: z.string().max(40), code: z.string().max(20) }), bodyDoc: true, response: z.object({ customer: S.customerProfileDto }) }),
  r("POST", "/api/public/stores/:label/customer/register", "Create a password account (phase 3.3b; the phone is not verified by this)", { auth: "public", status: 200, body: customerRegisterSchema, response: z.object({ customer: S.customerProfileDto }) }),
  r("POST", "/api/public/stores/:label/customer/login", "Sign in with phone and password (sets the customer cookie)", { auth: "public", status: 200, body: customerLoginSchema, response: z.object({ customer: S.customerProfileDto }) }),
  r("GET", "/api/public/stores/:label/customer/me", "The signed-in customer of this store (customer cookie)", { auth: "public", response: z.object({ customer: S.customerProfileDto }) }),
  r("POST", "/api/public/stores/:label/customer/logout", "Sign out on this device", { auth: "public", status: 204 }),
  r("POST", "/api/public/stores/:label/customer/logout-all", "Sign out on every device", { auth: "public", status: 204 }),
  // ---- phase 3.3: cart, saved addresses, checkout summary (shopper side, on the store's own host) and shipping methods (merchant)
  r("GET", "/api/public/stores/:label/cart", "The shopper's cart with current prices and stock problems (cart cookie; a signed-in customer's guest cart is folded in)", { auth: "public", response: S.cartViewDto }),
  r("POST", "/api/public/stores/:label/cart/items", "Add to a cart line (creates the cart and its cookie on the first add; rate limited per network)", { auth: "public", status: 200, body: cartLineInputSchema, response: S.cartViewDto }),
  r("PUT", "/api/public/stores/:label/cart/items", "Set a cart line's quantity (0 removes it)", { auth: "public", body: cartLineInputSchema, response: S.cartViewDto }),
  r("DELETE", "/api/public/stores/:label/cart", "Empty the cart", { auth: "public", status: 204 }),
  r("POST", "/api/public/stores/:label/checkout/quote", "Checkout summary for an address (typed or saved) and a shipping choice; read-only", { auth: "public", status: 200, body: checkoutQuoteSchema, response: S.checkoutSummaryDto }),
  r("GET", "/api/public/stores/:label/customer/addresses", "The signed-in customer's saved addresses (customer cookie; 401 without)", { auth: "public", response: z.array(S.savedAddressDto) }),
  r("POST", "/api/public/stores/:label/customer/addresses", "Save an address (at most 10)", { auth: "public", body: addressInputSchema, response: S.savedAddressDto }),
  r("PUT", "/api/public/stores/:label/customer/addresses/:addressId", "Change a saved address", { auth: "public", body: addressInputSchema, response: S.savedAddressDto }),
  r("DELETE", "/api/public/stores/:label/customer/addresses/:addressId", "Delete a saved address", { auth: "public", status: 204 }),
  r("GET", st("/shipping-methods"), "The store's shipping methods", { permission: "store.view", response: z.array(S.shippingMethodDto) }),
  r("PUT", st("/shipping-methods"), "Replace the shipping methods (applies to checkout at once, no publish)", { permission: "store.settings", body: replaceShippingMethodsSchema, response: z.array(S.shippingMethodDto) }),
  // ---- phase 3.4: orders (shoppers place and follow them on the store's own host; merchants manage them)
  r("POST", "/api/public/stores/:label/checkout/orders", "Place the order from the cart (cash on delivery, or online: the order then awaits its payment; the same requestKey returns the same order)", { auth: "public", body: placeOrderSchema, response: S.placedOrderDto }),
  r("GET", "/api/public/stores/:label/checkout/orders/:token", "Follow an order with its access token (guests)", { auth: "public", response: S.shopperOrderDto }),
  r("POST", "/api/public/stores/:label/checkout/orders/:token/cancel", "Cancel an order with its access token, until the store confirms it", { auth: "public", status: 200, response: S.shopperOrderDto }),
  r("POST", "/api/public/stores/:label/checkout/orders/:token/pay", "Open a Zarinpal payment for an unpaid online order (phase 3.5); answers where to send the buyer", { auth: "public", status: 200, response: S.paymentStartDto }),
  r("GET", "/api/public/stores/:label/checkout/payment-methods", "Which payment methods the store takes now (phase 3.5)", { auth: "public", response: z.object({ cod: z.boolean(), online: z.boolean(), gateways: z.array(z.enum(["ZARINPAL", "AQAYEPARDAKHT", "TOROBPAY"])), cardTransfer: z.boolean(), torobpayMarkupPermille: z.number().int().describe("Torob Pay installment price: markup in tenths of a percent on the items (0 = the cash price)") }) }),
  r("POST", "/api/public/stores/:label/checkout/orders/:token/receipt", "Send a card-to-card receipt (D35b-1): image as application/octet-stream; headers x-receipt-tracking-code and x-receipt-payer-last4 (percent-encoded)", { auth: "public", status: 204 }),
  r("POST", "/api/public/stores/:label/checkout/payments/verify", "The buyer is back from a gateway (Zarinpal: Authority/Status; Aghaye Pardakht: transid/status; Torob Pay: transactionId/state): verified server-side", { auth: "public", status: 200, body: verifyPaymentSchema, response: S.paymentReturnDto }),
  r("GET", "/api/public/stores/:label/customer/orders", "The signed-in customer's orders in this store, newest first (customer cookie; 401 without)", { auth: "public", response: z.array(S.shopperOrderDto) }),
  r("GET", "/api/public/stores/:label/customer/orders/:orderId", "One of the signed-in customer's orders", { auth: "public", response: S.shopperOrderDto }),
  r("POST", "/api/public/stores/:label/customer/orders/:orderId/cancel", "Cancel one of the signed-in customer's orders, until the store confirms it", { auth: "public", status: 200, response: S.shopperOrderDto }),
  r("POST", "/api/public/stores/:label/customer/orders/:orderId/pay", "Open a Zarinpal payment for one of the signed-in customer's unpaid online orders (phase 3.5)", { auth: "public", status: 200, response: S.paymentStartDto }),
  r("POST", "/api/public/stores/:label/customer/orders/:orderId/receipt", "Send a card-to-card receipt for one of the signed-in customer's orders (D35b-1; same body and headers)", { auth: "public", status: 204 }),
  r("POST", "/api/public/stores/:label/torob/products", "Torob Product API v3 for one store (reached on the store's own host at /torob_api/v3/products): Torob's signed token (X-Torob-Token, EdDSA, aud = the store's host) required; answers in Torob's own format", { auth: "public", status: 200 }),
  r("POST", "/api/public/stores/:label/visit", "Page-view beacon of the storefront (anonymous; bots, Do-Not-Track and unlisted stores are not counted; always 204)", { auth: "public", status: 204 }),
  r("GET", st("/overview"), "Store overview (M2): order value and paid revenue for today / 7 / 30 days, pending payments, action items, low stock", { permission: "orders.view", response: S.storeOverviewDto }),
  r("GET", st("/attention"), "Menu badges: new orders to confirm, receipts to review, abandoned carts (last 7 days)", { permission: "orders.view", response: S.storeAttentionDto }),
  r("GET", st("/abandoned-carts"), "Abandoned carts: carts with products untouched for an hour, last 7 days; signed-in shoppers' name and phone", { permission: "orders.view", response: S.abandonedCartListDto }),
  r("GET", st("/analytics"), "Trend charts (store dashboard): page views, visitors, orders, sales and new customers per Tehran day for 7 / 30 / 90 days, with the previous period for comparison", { permission: "orders.view", query: z.object({ days: z.enum(["7", "30", "90"]).optional() }), response: S.storeAnalyticsDto }),
  r("GET", st("/setup"), "Setup checklist (MVP item 3): active product, enabled shipping method, usable payment method, subdomain, published", { permission: "store.settings", response: S.storeSetupDto }),
  r("GET", st("/orders"), "The store's orders, newest first (keyset: pass nextCursor as before)", { permission: "orders.view", query: orderListQuerySchema, response: S.orderListDto }),
  r("GET", st("/orders/customer-stats"), "Order count, spending (not cancelled) and last order per customer (phase 3.3b; ids=comma list, at most 100)", { permission: "customers.view", query: z.object({ ids: z.string().max(6600).optional() }), response: z.array(z.object({ customerId: z.string(), orders: z.number(), spent: z.number(), lastOrderAt: z.string().nullable() })) }),
  r("GET", st("/orders/export"), "The orders as a CSV file (UTF-8 with BOM, for Excel): the list's filters and optionally the last 7 / 30 / 90 Tehran days, newest first, at most 20,000 rows; contains buyers' names, phones and addresses, so owner and manager only and every export is audited", { permission: "orders.view", query: orderExportQuerySchema, download: "text/csv" }),
  r("GET", st("/orders/:orderId"), "One order with its items and history", { permission: "orders.view", response: S.orderDto }),
  r("GET", st("/orders/:orderId/receipts"), "The order's card-to-card receipts (D35b-1; images separately)", { permission: "orders.view", response: z.array(S.receiptDto) }),
  r("GET", st("/orders/:orderId/receipts/:receiptId/image"), "One receipt image (image/webp, never cached)", { permission: "orders.view" }),
  r("POST", st("/orders/:orderId/receipts/:receiptId/review"), "Approve (the order is placed) or reject a card-to-card receipt", { permission: "orders.manage", status: 200, body: reviewReceiptSchema, response: z.object({ result: z.enum(["approved", "rejected"]), order: S.orderDto }) }),
  r("GET", st("/discounts"), "The store's discount codes with their use counts (phase 5.1)", { permission: "discounts.manage", response: z.array(S.discountDto) }),
  r("POST", st("/discounts"), "Create a discount code (applies at once)", { permission: "discounts.manage", status: 201, body: discountInputSchema, response: S.discountDto }),
  r("PUT", st("/discounts/:discountId"), "Change a discount code", { permission: "discounts.manage", body: discountInputSchema, response: S.discountDto }),
  r("POST", st("/discounts/:discountId/delete"), "Delete a discount code (orders keep their snapshot)", { permission: "discounts.manage", status: 204 }),
  r("GET", st("/campaigns"), "Flash deals (پیشنهاد شگفت‌انگیز): the store's campaigns with their products and state", { permission: "discounts.manage", response: z.array(S.campaignDto) }),
  r("POST", st("/campaigns"), "Create a campaign: products sell at the deal price between its start and end", { permission: "discounts.manage", body: campaignInputSchema, response: S.campaignDto }),
  r("PUT", st("/campaigns/:campaignId"), "Change a campaign (its product list is replaced)", { permission: "discounts.manage", body: campaignInputSchema, response: S.campaignDto }),
  r("POST", st("/campaigns/:campaignId/delete"), "Delete a campaign (prices go back at once)", { permission: "discounts.manage", status: 204 }),
  r("GET", st("/wheel"), "The prize wheel: settings, whether it is open, spin counts and the 50 latest spins (winners' names and phones)", { permission: "discounts.manage", response: S.storeWheelDto }),
  r("PUT", st("/wheel"), "Create or change the store's prize wheel", { permission: "discounts.manage", body: wheelInputSchema, response: S.storeWheelDto }),
  r("POST", st("/wheel/new-round"), "Start a new round: every customer may spin again", { permission: "discounts.manage", status: 200, response: S.storeWheelDto }),
  r("POST", st("/wheel/delete"), "Delete the wheel (won codes stay valid until they expire)", { permission: "discounts.manage", status: 204 }),
  r("GET", "/api/public/stores/:label/wheel", "A live store's open wheel (slices only, no chances) and the signed-in customer's result of this round", { auth: "public", response: S.publicWheelDto }),
  r("POST", "/api/public/stores/:label/wheel/spin", "A signed-in customer spins once per round; a prize is a single-use code bound to them", { auth: "public", status: 200, response: S.spinResultDto }),
  r("GET", st("/sms-settings"), "Order SMS of the store (phase 3.6): on/off, the merchant's mobile, this month's usage and the cap", { permission: "store.settings", response: S.storeSmsSettingsViewDto }),
  r("PUT", st("/sms-settings"), "Turn order SMS on or off and set the merchant's mobile", { permission: "store.settings", body: storeSmsSettingsSchema, response: S.storeSmsSettingsViewDto }),
  r("GET", st("/bank-cards"), "The store's bank cards for card-to-card payment (D35b-1); numbers masked unless the caller has payout.manage (D-22)", { permission: "store.view", response: S.merchantBankCardsDto }),
  r("PUT", st("/bank-cards"), "Create, replace or remove the store's bank cards (at most 5); owner only, audited in the same transaction (D-3)", { permission: "payout.manage", body: replaceBankCardsSchema, response: S.merchantBankCardsDto }),
  r("PUT", st("/payment-settings/torobpay"), "Torob Pay installment price: the store's markup on credit purchases, a percentage with one decimal (0..30); orders placed from now on", { permission: "secrets.manage", body: torobPayOptionsSchema, response: z.object({ torobpayMarkupPermille: z.number().int() }) }),
  r("POST", st("/payment-settings/torobpay/test"), "Torob Pay 'test connection': the saved values get a token and ask whether 100,000 toman may be bought on credit (nothing is created at Torob Pay); 10 per hour per store", { permission: "secrets.manage", status: 200, response: S.torobPayTestDto }),
  r("GET", st("/payment-settings"), "Online payment state (phase 3.5): platform switch, sandbox, whether the merchant id is set, the return address", { permission: "secrets.manage", response: S.paymentSettingsViewDto }),
  r("GET", st("/orders/:orderId/payments"), "The order's online payment attempts (phase 3.5): status, reference number, masked card", { permission: "orders.view", response: z.array(S.paymentAttemptDto) }),
  r("POST", st("/orders/:orderId/status"), "Confirm, ship, deliver or cancel an order (cancelling gives the stock back)", { permission: "orders.manage", status: 200, body: orderTransitionSchema, response: S.orderDto }),
  r("POST", st("/orders/:orderId/tracking"), "Set, change or clear (empty) the carrier's tracking code of a shipped order; the shopper sees it on their order page", { permission: "orders.manage", status: 200, body: setTrackingSchema, response: S.orderDto }),
  r("GET", st("/suspension"), "ADR 0003: whether the platform suspended this store, with its public message", { permission: "store.view", response: S.merchantSuspensionDto }),
  r("GET", st("/customers"), "The store's customers, newest first", { permission: "customers.view", query: z.object({ before: z.string().optional(), limit: z.number().int().min(1).max(100).optional(), q: z.string().max(60).optional() }), response: z.array(S.customerListItemDto) }),

  // ---- phase 3.1: platform operators (super admins; the role is checked in the database on every request)
  r("GET", "/api/platform/me", "The signed-in operator", { platform: true, response: z.object({ userId: z.string(), username: z.string(), role: z.enum(["SUPER_ADMIN"]) }) }),
  r("GET", "/api/platform/overview", "Platform counts", { platform: true, response: S.platformOverviewDto }),
  r("GET", "/api/platform/stores", "Every store, newest first", { platform: true, query: z.object({ before: z.string().optional(), limit: z.number().int().min(1).max(100).optional() }), response: z.array(S.platformStoreDto) }),
  r("POST", "/api/platform/stores/:id/suspend", "ADR 0003: suspend a store (storefront offline, staff writes refused except order management)", { platform: true, status: 204, body: suspendStoreSchema }),
  r("POST", "/api/platform/stores/:id/suspension/amend", "ADR 0003: change the reason or notes of the open suspension", { platform: true, status: 204, body: suspendStoreSchema }),
  r("POST", "/api/platform/stores/:id/restore", "ADR 0003: lift the suspension (never publishes the store or changes anything else)", { platform: true, status: 204, body: restoreStoreSchema }),
  r("GET", "/api/platform/stores/:id/suspensions", "ADR 0003: the store's suspension history with internal notes", { platform: true, response: z.array(S.storeSuspensionDto) }),
  r("GET", st("/tickets"), "The store's support requests to the platform, newest activity first", { permission: "support.write", response: z.array(S.ticketDto) }),
  r("POST", st("/tickets"), "Open a support request (at most five open at once)", { permission: "support.write", status: 201, body: createTicketSchema, response: S.ticketDto }),
  r("GET", st("/tickets/:ticketId"), "A support request with its messages", { permission: "support.write", response: S.ticketDetailDto }),
  r("POST", st("/tickets/:ticketId/messages"), "Write to a support request (reopens a closed one)", { permission: "support.write", status: 201, body: ticketReplySchema, response: S.ticketDto }),
  r("POST", st("/tickets/:ticketId/close"), "Close a support request", { permission: "support.write", status: 204 }),
  r("GET", "/api/platform/tickets", "Every store's support requests, newest activity first", { platform: true, query: ticketListQuerySchema, response: z.array(S.staffTicketDto) }),
  r("GET", "/api/platform/tickets/:ticketId", "A support request with its messages", { platform: true, response: S.staffTicketDetailDto }),
  r("POST", "/api/platform/tickets/:ticketId/messages", "Answer a support request (audited)", { platform: true, status: 201, body: ticketReplySchema, response: S.ticketDto }),
  r("POST", "/api/platform/tickets/:ticketId/status", "Set a support request's status (audited)", { platform: true, status: 204, body: ticketStatusSchema }),
  // ---- custom domains (D-DOMAINS): the merchant adds, checks and removes; the edge looks hosts up; Caddy asks before issuing a certificate
  r("GET", st("/domain"), "The store's addresses: subdomain, custom domain and its DNS instructions, canonical origin", { permission: "domain.manage", response: S.storeDomainStateDto }),
  r("PUT", st("/domain/custom"), "Add the store's own domain (pending until its DNS records are verified)", { permission: "domain.manage", status: 200, body: addCustomDomainSchema, response: S.storeDomainStateDto }),
  r("POST", st("/domain/custom/check"), "Check the custom domain's DNS records now; activates it when both pass", { permission: "domain.manage", status: 200, response: S.storeDomainStateDto }),
  r("POST", st("/domain/custom/delete"), "Remove the custom domain (the subdomain becomes the canonical address again)", { permission: "domain.manage", status: 200, response: S.storeDomainStateDto }),
  r("GET", "/api/public/hosts/:host", "The store behind a verified custom domain (the edge maps it to the store's label)", { auth: "public", response: S.hostRouteDto }),
  r("GET", "/api/internal/tls/ask", "Caddy's on-demand TLS check: 200 only for a verified custom domain (internal network; refused through the edge)", { auth: "public", query: z.object({ domain: z.string() }), response: z.object({ ok: z.literal(true) }) }),
  r("GET", "/api/public/stores/:label/canonical-host", "Where a store's shoppers should land: its verified custom domain, else its subdomain", { auth: "public", response: z.object({ host: z.string() }) }),
  r("GET", "/api/public/stores/:label/reviews", "Approved reviews of a product on a live store, with the rating summary", { auth: "public", query: publicReviewsQuerySchema, response: S.publicReviewsDto }),
  r("POST", "/api/public/stores/:label/reviews", "A signed-in customer reviews a product (waits for the merchant's approval)", { auth: "public", status: 204, body: submitReviewSchema }),
  r("GET", st("/reviews"), "The store's product reviews for moderation, newest first", { permission: "content.manage", query: reviewListQuerySchema, response: z.array(S.storeReviewDto) }),
  r("POST", st("/reviews/:reviewId/status"), "Approve or reject a review", { permission: "content.manage", status: 204, body: reviewStatusSchema }),
  r("POST", st("/reviews/:reviewId/reply"), "Answer a review publicly (empty text removes the answer)", { permission: "content.manage", status: 204, body: reviewReplySchema }),
  r("GET", st("/blog"), "The store's blog posts (without their text), newest first", { permission: "content.manage", response: z.array(S.blogPostSummaryDto) }),
  r("GET", st("/blog/:postId"), "One blog post with its text", { permission: "content.manage", response: S.blogPostDto }),
  r("POST", st("/blog"), "Write a blog post (at most 50 per store); a post marked PUBLISHED goes live with the next store publish", { permission: "content.manage", status: 201, body: postInputSchema, response: S.blogPostDto }),
  r("PUT", st("/blog/:postId"), "Change a blog post", { permission: "content.manage", body: postInputSchema, response: S.blogPostDto }),
  r("POST", st("/blog/:postId/delete"), "Delete a blog post", { permission: "content.manage", status: 204 }),
  r("GET", st("/billing"), "The store's subscription and state, the plans on sale and recent purchases (owner only)", { permission: "billing.manage", response: S.storeBillingDto }),
  r("POST", st("/billing/pay"), "Buy a plan: wallet credit first, the rest through the platform's gateway. Active at once when the wallet covers it; otherwise the gateway address to pay at (owner only)", { permission: "billing.manage", status: 200, body: payPlanSchema, response: S.payResultDto }),
  r("POST", st("/billing/topup"), "Charge the wallet through the platform's gateway; answers the gateway address to pay at (owner only)", { permission: "billing.manage", status: 200, body: topupSchema, response: S.topupResultDto }),
  r("POST", st("/billing/payments/verify"), "The buyer is back from the gateway: verify the payment on the server and grant what was paid for, once (owner only)", { permission: "billing.manage", status: 200, body: verifyPlatformPaymentSchema, response: S.platformPaymentReturnDto }),
  r("GET", st("/wallet"), "The store's wallet balance and ledger (owner only)", { permission: "billing.manage", response: S.walletDto }),
  r("GET", st("/referral"), "The store's referral code, the stores it invited, and who invited it (owner only)", { permission: "billing.manage", response: S.referralInfoDto }),
  r("POST", st("/referral/redeem"), "Enter the referral code of the store that invited this one (once, before the first paid purchase)", { permission: "billing.manage", status: 204, body: redeemReferralSchema }),
  r("GET", "/api/platform/plans", "All subscription plans", { platform: true, response: z.array(S.planDto) }),
  r("POST", "/api/platform/plans", "Create a subscription plan (audited)", { platform: true, status: 201, body: planInputSchema, response: S.planDto }),
  r("PUT", "/api/platform/plans/:planId", "Change a plan; active=false stops new purchases (audited)", { platform: true, body: planInputSchema, response: S.planDto }),
  r("GET", "/api/platform/stores/:id/billing", "One store's subscription, wallet, purchases and referrals", { platform: true, response: S.staffStoreBillingDto }),
  r("POST", "/api/platform/stores/:id/purchases", "Record a subscription purchase the store paid for (money moves in one transaction; audited)", { platform: true, status: 201, body: purchaseInputSchema, response: S.purchaseResultDto }),
  r("POST", "/api/platform/stores/:id/wallet-adjust", "Add or remove wallet credit with a reason (audited)", { platform: true, status: 200, body: walletAdjustSchema, response: z.object({ balanceToman: z.number().int() }) }),
  r("GET", "/api/platform/dashboard", "Platform figures per Tehran day for 7, 30 or 90 days with the previous period, and today's counters", { platform: true, query: z.object({ days: z.enum(["7", "30", "90"]).optional() }), response: S.platformDashboardDto }),
  r("GET", "/api/platform/accounts", "Accounts, newest first (search by username or name)", { platform: true, query: accountListQuerySchema, response: z.array(S.platformAccountDto) }),
  r("GET", "/api/platform/accounts/:userId", "One account with its stores", { platform: true, response: S.platformAccountDetailDto }),
  r("GET", "/api/platform/stores/:id/detail", "One store in detail: owner, counts (never order values), subscription and wallet", { platform: true, response: S.platformStoreDetailDto }),
  r("GET", "/api/platform/activity", "The platform's own activity log (what super admins did), newest first", { platform: true, query: platformActivityQuerySchema, response: z.array(S.platformActivityDto) }),
  r("GET", "/api/platform/invites", "Invitation codes (newest 100; never the codes themselves)", { platform: true, response: z.array(S.inviteDto) }),
  r("POST", "/api/platform/invites", "Issue a single-use invitation code (returned once with its sign-up link; audited)", { platform: true, status: 201, body: createInviteSchema, response: z.object({ id: z.string(), code: z.string(), url: z.string(), expiresAt: z.string() }) }),
  r("POST", "/api/platform/invites/:id/revoke", "Revoke an unused invitation (audited)", { platform: true, status: 204 }),
  r("GET", "/api/platform/users", "Find a user by username (for account recovery)", { platform: true, query: z.object({ username: z.string().max(64) }), response: S.platformUserDto }),
  r("POST", "/api/platform/users/:userId/recovery", "Issue a 24 h single-use recovery link after verifying the owner's identity outside the app (admin password re-entered, reason, attestation; every session ends; audited)", { platform: true, status: 200, body: recoveryRequestSchema, response: z.object({ url: z.string(), expiresAt: z.string() }) }),
  r("GET", "/api/platform/admins", "Super admins", { platform: true, response: z.array(S.platformAdminDto) }),
  r("POST", "/api/platform/admins", "Make an existing account a super admin", { platform: true, status: 201, body: doc({ username: z.string().max(64) }), bodyDoc: true, response: z.object({ userId: z.string() }) }),
  r("POST", "/api/platform/admins/:userId/revoke", "Revoke a super admin (never oneself or the last one)", { platform: true, status: 204 }),
  r("GET", "/api/platform/settings", "SMS, payment and AI settings, and which platform secrets are set (never their values)", { platform: true, response: S.platformSettingsViewDto }),
  r("PATCH", "/api/platform/settings/:group", "Update one settings group (sms, payment, ai, rates, pilot)", { platform: true, body: doc({ "...": z.unknown().describe("the group's fields (smsSettingsSchema, paymentSettingsSchema, aiSettingsSchema, ratesSettingsSchema, pilotSettingsSchema)") }), bodyDoc: true, response: S.platformSettingsDto }),
  r("POST", "/api/platform/secrets/:name", "Set a platform secret (write-only; allowlisted names)", { platform: true, status: 204, body: secretValueSchema }),
  r("POST", "/api/platform/secrets/:name/delete", "Delete a platform secret", { platform: true, status: 204 }),

  // ---- phase 3.2b: rates (super admins)
  r("GET", "/api/platform/rates", "Current rates, rates waiting for confirmation, recent history", { platform: true, response: S.platformRatesDto }),
  r("POST", "/api/platform/rates", "Enter a rate by hand (applied at once; linked prices follow)", { platform: true, status: 201, body: doc({ code: z.enum(RATE_CODES), rateToman: z.number().int() }), bodyDoc: true, response: S.rateRowDto }),
  r("POST", "/api/platform/rates/refresh", "Fetch the rates from the provider now (as the hourly job does: plausible small moves applied, the first rate and big jumps held); at most once every 30 seconds", { platform: true, status: 200, response: S.rateFetchStatusDto }),
  r("POST", "/api/platform/rates/:rateId/confirm", "Apply a held rate", { platform: true, status: 204 }),
  r("POST", "/api/platform/rates/:rateId/reject", "Reject a held rate", { platform: true, status: 204 }),
];

