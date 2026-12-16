import { z } from "zod";
import type * as D from "../dto/index.js";
import { PERMISSIONS, STAFF_ROLES, STORE_ROLES } from "../modules/access/permissions.js";
import type { PageEditorRules } from "../templates/editor.js";
import type { PageSection, SectionIssue } from "../templates/section-parse.js";
import { PAGE_TYPES } from "../templates/sections.js";
import { aiSettingsSchema, paymentSettingsSchema, pilotSettingsSchema, ratesSettingsSchema, registrationSettingsSchema, smsSettingsSchema } from "../modules/platform/settings.js";
import type { StorefrontData } from "../templates/storefront-data.js";
import { RATE_CODES, RATE_FETCH_FAILURES } from "../modules/pricing/pricing.js";
import { TOROBPAY_TEST_RESULTS } from "../modules/orders/orders.js";
import { PLAN_FEATURE_KEYS, type PlanFeature } from "../modules/billing/billing.js";

/**
 * Response schemas of the API contract (phase 2.5). They DESCRIBE the JSON the API already returns: each one is pinned to its wire type
 * in `dto/index.ts` by a two-way compile-time check at the bottom of this file, and `apps/api/src/dto.check.ts` pins those types to the
 * real service results. So the OpenAPI document cannot drift from the code without `tsc` failing.
 * Deeply nested editor/storefront structures are referenced as opaque objects (`z.custom`): they have their own validators elsewhere.
 */
const iso = z.string().describe("ISO 8601 date-time");
const storeStatus = z.enum(["DRAFT", "PUBLISHED", "UNPUBLISHED"]);
const productStatus = z.enum(["DRAFT", "ACTIVE", "ARCHIVED"]);
const opaque = <T>(name: string) => z.custom<T>(() => true).describe(name);

/** What an image upload answers: the stored media (the key is relative; the dashboard builds the address). */
export const mediaUploadDto = z.object({ id: z.string(), key: z.string(), width: z.number().nullable(), height: z.number().nullable(), sizeBytes: z.number(), mimeType: z.string() });
export const mediaRefDto = z.object({ id: z.string(), key: z.string(), width: z.number().nullable(), height: z.number().nullable() });
export const storeDto = z.object({
  id: z.string(),
  name: z.string(),
  status: storeStatus,
  settings: z.unknown(),
  businessCategory: z.string(),
  draftRevision: z.number(),
  publishedAt: iso.nullable(),
  createdAt: iso,
  updatedAt: iso,
  logo: mediaRefDto.nullable(),
  templateVersion: z.object({ version: z.number(), template: z.object({ key: z.string(), name: z.string() }) }),
});
export const templateOptionDto = z.object({ key: z.string(), name: z.string(), description: z.string() });
export const onboardingFactDto = z.object({ id: z.string(), name: z.string(), status: storeStatus, categories: z.number(), products: z.number(), hasSubdomain: z.boolean() });
export const categoryDto = z.object({ id: z.string(), name: z.string(), slug: z.string(), createdAt: iso, _count: z.object({ products: z.number() }) });
export const productDto = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  description: z.string(),
  price: z.number().describe("Toman"),
  compareAtPrice: z.number().nullable().describe("Toman: the price before discount, struck through on the storefront; null = none"),
  stockQuantity: z.number(),
  weightGrams: z.number().nullable().describe("grams; null = unknown (weight-based shipping counts the method's default)"),
  specs: z.unknown(),
  status: productStatus,
  categoryId: z.string().nullable(),
  category: z.object({ id: z.string(), name: z.string() }).nullable(),
  image: mediaRefDto.nullable(),
  createdAt: iso,
  updatedAt: iso,
  _count: z.object({ variants: z.number().int(), priceLinks: z.number().int() }).describe("with variants, price and stock come from them; a link on a product without variants owns its price"),
  gallery: z.array(z.object({ media: mediaRefDto })).describe("the extra images after `image` (at most five), in order"),
});
/** Sales channels of a store (Torob first). */
export const channelCardDto = z.object({
  key: z.string(),
  name: z.string(),
  description: z.string(),
  available: z.boolean().describe("false = coming soon"),
  connected: z.boolean(),
  connectedAt: z.string().nullable(),
  torob: z
    .object({
      apiUrl: z.string().nullable(),
      readiness: z.object({ published: z.boolean(), items: z.number().int(), products: z.number().int(), withoutImage: z.array(z.string()), smallImage: z.array(z.string()) }),
    })
    .nullable(),
});
export const channelsDto = z.object({ channels: z.array(channelCardDto) });

/** Product import: what happened to each row of one batch. */
export const productImportResultDto = z.object({
  outcomes: z.array(
    z.union([
      z.object({ row: z.number().int(), name: z.string(), result: z.enum(["created", "updated"]), productId: z.string(), warnings: z.array(z.string()) }),
      z.object({ row: z.number().int(), name: z.string(), result: z.literal("failed"), error: z.string(), limit: z.literal(true).optional().describe("the store's product limit is reached; the panel stops the import") }),
    ]),
  ),
});
/** Phase 3.2: one purchasable combination of a product. */
export const variantDto = z.object({
  id: z.string(),
  options: z.array(z.object({ name: z.string(), value: z.string() })),
  optionsKey: z.string(),
  sku: z.string().nullable(),
  price: z.number(),
  compareAtPrice: z.number().nullable().describe("Toman: the price before discount of this combination; null = none"),
  stockQuantity: z.number().describe("sellable quantity: active reservations are already taken out"),
  position: z.number(),
});
export const productListDto = z.object({ items: z.array(productDto), total: z.number(), page: z.number(), pageSize: z.number(), totalPages: z.number() });
/** v1 only: keyset pages (phase 2.5). `nextCursor` is opaque; null on the last page. */
export const productCursorListDto = z.object({ items: z.array(productDto), total: z.number(), limit: z.number(), nextCursor: z.string().nullable() });
export type ProductCursorListDto = z.infer<typeof productCursorListDto>;

export const editResultDto = z.object({ changed: z.boolean(), revision: z.number() });
export const pageSummaryDto = z.object({
  type: z.enum(PAGE_TYPES),
  title: z.string(),
  slug: z.string(),
  isVisible: z.boolean(),
  canHide: z.boolean(),
  revision: z.number(),
  sectionCount: z.number(),
  invalidCount: z.number(),
  archivedCount: z.number(),
});
export const pageEditorViewDto = pageSummaryDto.extend({
  storeId: z.string(),
  sections: z.array(opaque<PageSection>("PageSection")),
  dormant: z.array(z.object({ id: z.string(), type: z.string(), label: z.string(), preview: z.string() })),
  issues: z.array(z.object({ index: z.number(), reason: z.enum(["not_an_array", "invalid_envelope", "unsupported_type", "invalid_props", "duplicate_singleton"]), preview: z.string() })),
  images: z.record(z.string(), z.object({ key: z.string(), width: z.number(), height: z.number() })),
  rules: opaque<PageEditorRules>("PageEditorRules"),
  maxSections: z.number(),
});
export const publishResultDto = z.object({
  versionId: z.string(),
  number: z.number(),
  draftRevision: z.number(),
  snapshotBytes: z.number(),
  contentHash: z.string(),
  lockHeldMs: z.number(),
  budgetExceeded: z.boolean(),
  buildMs: z.number(),
});
export const publishStateDto = z.object({
  status: storeStatus,
  draftRevision: z.number(),
  publishedAt: iso.nullable(),
  live: z.object({ number: z.number(), draftRevision: z.number(), createdAt: iso, snapshotBytes: z.number() }).nullable(),
  subdomain: z.string().nullable(),
  mayHaveUnpublishedChanges: z.boolean(),
});
export const versionDto = z.object({ id: z.string(), number: z.number(), createdAt: iso, snapshotBytes: z.number(), draftRevision: z.number(), contentHash: z.string() });
export const subdomainStateDto = z.object({ current: z.string().nullable(), reserved: z.array(z.object({ host: z.string(), until: iso })) });
const storefrontData = opaque<StorefrontData>("StorefrontData (validated by storefrontDataSchema)");
export const draftPreviewDto = z.object({
  data: storefrontData,
  notes: z.object({
    settingsFallback: z.boolean(),
    excludedProductCount: z.number(),
    skippedSections: z.array(z.object({ pageType: z.string(), issues: z.array(opaque<SectionIssue>("SectionIssue")) })),
    dormantSectionCount: z.number(),
    invalidSpecsProductCount: z.number(),
  }),
  candidate: z.object({ key: z.string(), name: z.string() }).nullable(),
});
export const liveStoreDto = z.object({ storeId: z.string(), versionId: z.string(), liveSince: iso });
export const publicStoreDto = z.object({ live: liveStoreDto, data: storefrontData, channels: z.array(z.string()).describe("sales channels the store is connected to (e.g. torob): the storefront adds their tags") });

export const sessionUserDto = z.object({ id: z.string(), username: z.string(), name: z.string() });
export const memberDto = z.object({ userId: z.string(), username: z.string(), name: z.string(), role: z.enum(STORE_ROLES), since: iso.nullable() });
export const invitationDto = z.object({ id: z.string(), username: z.string(), name: z.string(), role: z.enum(STAFF_ROLES), createdAt: iso, expiresAt: iso });
export const teamDto = z.object({ members: z.array(memberDto), invitations: z.array(invitationDto) });
export const myInvitationDto = z.object({ id: z.string(), storeId: z.string(), storeName: z.string(), role: z.enum(STAFF_ROLES), invitedBy: z.string(), expiresAt: iso });
export const sharedStoreDto = z.object({ storeId: z.string(), name: z.string(), role: z.enum(STAFF_ROLES) });
export const auditEventDto = z.object({
  id: z.string(),
  action: z.string(),
  actorId: z.string().nullable(),
  actorUsername: z.string().nullable(),
  targetType: z.string().nullable(),
  targetId: z.string().nullable(),
  metadata: z.unknown(),
  createdAt: iso,
});
export const storeAccessDto = z.object({ role: z.enum(STORE_ROLES), permissions: z.array(z.enum(PERMISSIONS)).describe("what this role may do in this store (the API enforces every route regardless)") });
export const secretListDto = z.object({ configured: z.boolean(), secrets: z.array(z.object({ name: z.string(), hint: z.string().nullable(), updatedAt: iso })) });

// ---- phase 3.1: customers and platform operators (pinned to the service results in apps/api/src/dto.check.ts)
export const customerProfileDto = z.object({ id: z.string(), phone: z.string().describe("+989xxxxxxxxx"), name: z.string().nullable(), phoneVerified: z.boolean().describe("proven by an SMS code (phase 3.3b)") });
export const customerListItemDto = z.object({ id: z.string(), phone: z.string(), name: z.string().nullable(), phoneVerifiedAt: iso.nullable(), lastLoginAt: iso.nullable(), createdAt: iso });
export const otpRequestedDto = z.object({ resendAfterSeconds: z.number(), expiresInSeconds: z.number() });

// ---- phase 3.3: cart, shipping, addresses, checkout summary (all money in toman, integers)
const lineProblem = z.enum(["unavailable", "choose_variant", "out_of_stock", "not_enough_stock"]);
export const pricedLineDto = z.object({
  productId: z.string(),
  variantId: z.string().nullable(),
  quantity: z.number(),
  name: z.string(),
  slug: z.string().nullable(),
  variantLabel: z.string(),
  imageKey: z.string().nullable(),
  unitPrice: z.number().describe("current price: the published price with live gold/dollar prices applied"),
  lineTotal: z.number().describe("0 when the line has a problem"),
  problem: lineProblem.nullable().describe("null = can be bought as is"),
  available: z.number().nullable().describe("what is left, when less than asked for"),
});
export const cartViewDto = z.object({ lines: z.array(pricedLineDto), subtotal: z.number(), count: z.number().describe("units in the cart") });
const shippingKind = z.enum(["FLAT", "WEIGHT", "PICKUP"]);
export const shippingOptionDto = z.object({
  methodId: z.string(),
  name: z.string(),
  kind: shippingKind,
  description: z.string(),
  cost: z.number(),
  freeByThreshold: z.boolean(),
  cashOnDelivery: z.object({ available: z.boolean(), fee: z.number() }),
});
export const checkoutSummaryDto = z.object({
  lines: z.array(pricedLineDto),
  subtotal: z.number(),
  shippingOptions: z.array(shippingOptionDto).describe("methods offered for the address's province"),
  shippingMethodId: z.string().nullable(),
  shippingCost: z.number(),
  cashOnDelivery: z.boolean(),
  codFee: z.number(),
  discount: z.object({ code: z.string(), amount: z.number(), itemsDiscount: z.number(), shippingDiscount: z.number() }).nullable().describe("phase 5.1: the applied code"),
  discountError: z.object({ code: z.string(), reason: z.string(), message: z.string(), minOrder: z.number().optional() }).nullable().describe("phase 5.1: why the code given does not apply"),
  total: z.number(),
  ready: z.boolean().describe("an order could be placed now (phase 3.4)"),
  blockers: z.array(z.enum(["empty_cart", "line_problems", "no_address", "no_shipping_for_province", "choose_shipping", "shipping_unavailable", "cod_unavailable", "discount_invalid"])),
});
export const savedAddressDto = z.object({
  id: z.string(),
  recipientName: z.string(),
  phone: z.string().describe("+989xxxxxxxxx"),
  province: z.string().describe("province code (packages/shared/src/modules/checkout/provinces.ts)"),
  city: z.string(),
  line: z.string(),
  postalCode: z.string(),
});
// ---- phase 3.4: orders (money in toman; the snapshot taken at checkout)
const orderStatus = z.enum(["AWAITING_PAYMENT", "PLACED", "CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED", "EXPIRED"]);
export const orderDto = z.object({
  id: z.string(),
  number: z.number().describe("gap-free per store; also the invoice number"),
  status: orderStatus,
  createdAt: iso,
  customerId: z.string().nullable(),
  address: z.object({ recipientName: z.string(), phone: z.string(), province: z.string(), city: z.string(), line: z.string(), postalCode: z.string() }),
  shipping: z.object({ name: z.string(), kind: z.enum(["FLAT", "WEIGHT", "PICKUP"]), cost: z.number() }),
  paymentMethod: z.enum(["COD", "ONLINE", "CARD_TRANSFER"]),
  paymentGateway: z.enum(["ZARINPAL", "AQAYEPARDAKHT", "TOROBPAY"]).nullable().describe("the online gateway (ONLINE orders)"),
  discountCode: z.string().nullable().describe("phase 5.1: the discount code used"),
  discountAmount: z.number().describe("phase 5.1: the whole discount in toman (items + shipping); total already reflects it"),
  paymentDeadline: iso.nullable().describe("online orders: the order can be paid until then (then it expires and the stock goes back)"),
  payment: z.object({ refId: z.string(), cardPan: z.string().nullable().describe("masked"), paidAt: iso }).nullable().describe("the verified online payment"),
  subtotal: z.number(),
  codFee: z.number(),
  installmentFee: z.number().describe("Torob Pay installment price: the store's markup on a credit purchase (toman); 0 otherwise"),
  total: z.number(),
  itemCount: z.number(),
  note: z.string(),
  trackingCode: z.string().nullable().describe("the carrier's tracking code, entered by the store when it ships the order"),
  items: z.array(z.object({ productId: z.string(), variantId: z.string().nullable(), name: z.string(), variantLabel: z.string(), unitPrice: z.number(), quantity: z.number(), lineTotal: z.number(), weightGrams: z.number().nullable() })),
  history: z.array(z.object({ from: orderStatus.nullable(), to: orderStatus, actor: z.enum(["CUSTOMER", "MERCHANT", "SYSTEM"]), note: z.string(), at: iso })),
});
export const bankCardDto = z.object({ cardNumber: z.string().describe("16 digits"), holderName: z.string(), bankName: z.string() });
/** The merchant's view of the store's cards (D-3, D-22): full numbers only for a role with `payout.manage` (the owner), masked otherwise. */
export const merchantBankCardsDto = z.object({
  canManage: z.boolean().describe("the caller may replace the cards (payout.manage: owner only)"),
  cards: z.array(bankCardDto.extend({ cardNumber: z.string().describe("full 16 digits for the owner; 603799******7893 for other roles") })),
});
const receiptStatus = z.enum(["SUBMITTED", "APPROVED", "REJECTED"]);
export const transferInfoDto = z.object({
  cards: z.array(bankCardDto).describe("where to transfer (only while the order waits for payment)"),
  receipts: z.array(z.object({ status: receiptStatus, payerCardLast4: z.string(), reviewNote: z.string(), createdAt: iso, reviewedAt: iso.nullable() })),
  canSubmit: z.boolean().describe("a receipt can be sent now"),
});
export const receiptDto = z.object({ id: z.string(), status: receiptStatus, trackingCode: z.string(), payerCardLast4: z.string(), reviewNote: z.string(), createdAt: iso, reviewedAt: iso.nullable() });
export const shopperOrderDto = z.object({
  order: orderDto,
  canCancel: z.boolean(),
  canPay: z.boolean().describe("an unpaid online order still within its payment window"),
  transfer: transferInfoDto.nullable().describe("card-to-card orders, single-order answers only"),
  storeOpen: z.boolean().describe("ADR 0003: the store takes new orders now (false: offline; the shopper still follows this order)"),
});
// ---- phase 3.5: online payment
export const paymentStartDto = z.object({ url: z.string().describe("the Zarinpal page to send the buyer to") });
export const paymentReturnDto = z.object({
  outcome: z.enum(["paid", "pending", "failed", "closed", "refund"]).describe("pending = not settled yet (checked again shortly); closed = the order was cancelled or expired; refund = captured on an order no longer payable (the store returns it)"),
  accessToken: z.string().nullable().describe("the order link: only for the browser that opened the payment (return-key cookie) or the order's signed-in customer"),
});
export const paymentSettingsViewDto = z.object({
  sandbox: z.boolean(),
  secretsReady: z.boolean().describe("false: the server cannot store secrets (no master keys)"),
  gateways: z.array(
    z.object({
      gateway: z.enum(["ZARINPAL", "AQAYEPARDAKHT", "TOROBPAY"]),
      platformEnabled: z.boolean(),
      configured: z.boolean().describe("the store's credential (merchant id / pin) is set"),
      valid: z.boolean(),
      active: z.boolean().describe("shoppers can pay through it now"),
      callbackUrl: z.string().nullable().describe("its domain must be the one registered for the gateway"),
    }),
  ),
  torobpayMarkupPermille: z.number().int().describe("Torob Pay installment price: the store's markup in tenths of a percent (0..300)"),
});
export const torobPayTestDto = z.object({
  result: z.enum(TOROBPAY_TEST_RESULTS),
  code: z.number().int().nullable().describe("Torob Pay's error code (or the HTTP status), for support"),
  eligible: z.boolean().nullable().describe("with result ok: whether 100,000 toman may be bought on credit (null = no answer)"),
  eligibility: z.object({
    reason: z.enum(["no_answer", "not_json", "unknown_shape", "error"]),
    http: z.number().int().nullable(),
    keys: z.array(z.string()).optional().describe("unknown_shape: the names of the answer's top-level fields (never values)"),
    message: z.string().optional().describe("error: Torob Pay's own short message (shown to the store's owner and managers only)"),
  }).optional().describe("when eligible is null: what the eligibility call gave back"),
});
export const paymentAttemptDto = z.object({ status: z.enum(["CREATED", "VERIFYING", "PAID", "FAILED", "EXPIRED", "REFUND_REQUIRED", "REFUNDED"]), refId: z.string().nullable(), cardPan: z.string().nullable(), createdAt: iso, verifiedAt: iso.nullable() });
export const placedOrderDto = shopperOrderDto.extend({ accessToken: z.string().describe("follow or cancel the order with it (keep it secret: it is the order link)") });
export const orderListDto = z.object({ items: z.array(orderDto), nextCursor: z.string().nullable() });
// ---- M2: the store overview (rules in modules/orders/overview.ts; money in toman)
const amountDto = z.object({ count: z.number().int(), total: z.number().int() });
const periodSummaryDto = z.object({ orders: amountDto.describe("order value: PLACED…DELIVERED, every method"), paid: amountDto.describe("GROSS paid revenue: COD when DELIVERED; online and card-to-card from PLACED. Completed refunds are NOT deducted (no refund records exist yet); not net revenue") });
// ---- seasonal campaigns: flash deals and the prize wheel
const occasionEnum = z.enum(["YALDA", "BLACK_FRIDAY", "NOWRUZ", "GENERAL"]);
const prizeEnum = z.enum(["PERCENT", "FIXED", "FREE_SHIPPING", "NONE"]);
export const campaignDto = z.object({
  id: z.string(),
  title: z.string(),
  occasion: occasionEnum,
  startsAt: iso,
  endsAt: iso,
  active: z.boolean(),
  createdAt: iso,
  state: z.enum(["scheduled", "running", "ended", "off"]),
  items: z.array(z.object({ productId: z.string(), percent: z.number().int(), name: z.string(), price: z.number().int().describe("the product's own price, before the deal"), onSale: z.boolean() })),
});
export const spinResultDto = z.object({
  segment: z.number().int(),
  label: z.string(),
  prize: prizeEnum,
  value: z.number().int(),
  code: z.string().nullable().describe("the won discount code, usable once by the winner only; null for an empty slice"),
  expiresAt: iso.nullable(),
});
export const storeWheelDto = z.object({
  wheel: z
    .object({
      id: z.string(),
      title: z.string(),
      occasion: occasionEnum,
      active: z.boolean(),
      startsAt: iso.nullable(),
      endsAt: iso.nullable(),
      segments: z.array(z.object({ label: z.string(), prize: prizeEnum, value: z.number().int(), weight: z.number().int() })),
      codeValidDays: z.number().int(),
      minOrder: z.number().int().nullable(),
      maxDiscount: z.number().int().nullable(),
      round: z.number().int(),
      updatedAt: iso,
    })
    .nullable(),
  open: z.boolean(),
  stats: z.object({ spins: z.number().int(), won: z.number().int(), used: z.number().int() }).nullable(),
  recent: z.array(
    z.object({ round: z.number().int(), label: z.string(), prize: prizeEnum, value: z.number().int(), code: z.string().nullable(), expiresAt: iso.nullable(), createdAt: iso, customer: z.object({ name: z.string().nullable(), phone: z.string() }), used: z.boolean() }),
  ),
});
export const publicWheelDto = z.object({
  wheel: z
    .object({
      title: z.string(),
      occasion: occasionEnum,
      segments: z.array(z.object({ label: z.string(), color: z.string() })),
      codeValidDays: z.number().int(),
      minOrder: z.number().int().nullable(),
      mine: spinResultDto.nullable(),
      signedIn: z.boolean(),
    })
    .nullable()
    .describe("null when the store has no open wheel"),
});

/** The store menu's badges (refreshed by the dashboard every minute). */
export const storeAttentionDto = z.object({
  newOrders: z.number().int().describe("PLACED orders waiting for confirmation"),
  receiptsToReview: z.number().int(),
  abandonedCarts: z.number().int().describe("carts with products untouched for an hour, within the last 7 days"),
});
const abandonedCartDto = z.object({
  id: z.string(),
  customer: z.object({ id: z.string(), name: z.string().nullable(), phone: z.string() }).nullable().describe("null for a guest (no contact details)"),
  lines: z.array(z.object({ productId: z.string(), name: z.string(), variant: z.string().nullable(), quantity: z.number().int(), unitPrice: z.number().int().describe("current price, toman"), imageKey: z.string().nullable(), available: z.boolean() })),
  itemCount: z.number().int(),
  subtotal: z.number().int(),
  lastActivityAt: iso,
  createdAt: iso,
});
export const abandonedCartListDto = z.object({
  windowDays: z.number().int(),
  afterMinutes: z.number().int(),
  total: z.number().int(),
  withContact: z.number().int(),
  totalValue: z.number().int(),
  carts: z.array(abandonedCartDto).describe("the most recent first, at most 100"),
});
export const storeOverviewDto = z.object({
  generatedAt: iso,
  periods: z.object({ today: periodSummaryDto, days7: periodSummaryDto, days30: periodSummaryDto }).describe("by order date, Tehran calendar days"),
  pending: z.object({ codToCollect: amountDto, onlineAwaiting: amountDto, cardReceiptInReview: amountDto, cardAwaitingCustomer: amountDto }).describe("money still expected, any order date"),
  actions: z.object({ receiptsToReview: z.number().int(), toConfirm: z.number().int(), toShip: z.number().int() }),
  lowStock: z.object({
    threshold: z.number().int(),
    total: z.number().int().describe("active products with stock at or below the threshold (any variant)"),
    items: z.array(z.object({ productId: z.string(), name: z.string(), stock: z.number().int().describe("the product's stock, or its lowest variant's") })),
  }),
});
// ---- MVP item 3: the setup checklist (rules in modules/stores/setup.ts)
export const storeSetupDto = z.object({
  items: z.array(z.object({ key: z.enum(["product", "shipping", "payment", "subdomain", "publish"]), done: z.boolean() })),
  paymentMethods: z.array(z.enum(["cod", "online", "cardTransfer"])).describe("payment methods usable now: cash on delivery needs an enabled shipping method that allows it"),
  complete: z.boolean(),
});
// ---- store trend charts (rules in modules/analytics/analytics.ts)
const dayStatsShape = { views: z.number().int(), visitors: z.number().int(), orders: z.number().int(), sales: z.number().int().describe("toman, gross order value"), customers: z.number().int() };
export const storeAnalyticsDto = z.object({
  days: z.union([z.literal(7), z.literal(30), z.literal(90)]),
  from: z.string().describe("first Tehran day of the period, YYYY-MM-DD"),
  to: z.string().describe("last Tehran day (today), YYYY-MM-DD"),
  trackingSince: z.string().nullable().describe("first day page views were recorded; visit figures are zero before it"),
  series: z.array(z.object({ day: z.string(), ...dayStatsShape })).describe("one entry per day, oldest first, zeros for days without data"),
  totals: z.object({ current: z.object(dayStatsShape), previous: z.object(dayStatsShape).describe("the same number of days right before the period") }),
  conversionPercent: z.number().nullable().describe("orders per hundred visitors in the period; null without visitors"),
});
export const shippingMethodDto = z.object({
  id: z.string(),
  name: z.string(),
  kind: shippingKind,
  enabled: z.boolean(),
  description: z.string(),
  price: z.number(),
  perKg: z.number(),
  defaultItemGrams: z.number(),
  provinces: z.array(z.string()),
  provincePrices: z.array(z.object({ province: z.string(), price: z.number() })),
  freeAbove: z.number().nullable(),
  cashOnDelivery: z.object({ enabled: z.boolean(), provinces: z.array(z.string()), fee: z.number() }),
});
export const platformOverviewDto = z.object({ users: z.number(), stores: z.number(), publishedStores: z.number(), products: z.number(), customers: z.number() });
export const platformStoreDto = z.object({
  id: z.string(),
  name: z.string(),
  status: storeStatus,
  ownerUsername: z.string(),
  subdomain: z.string().nullable(),
  products: z.number(),
  createdAt: iso,
  suspended: z.boolean().describe("ADR 0003: suspended by the platform (independent of the merchant status)"),
});
export const platformAdminDto = z.object({ userId: z.string(), username: z.string(), name: z.string(), role: z.enum(["SUPER_ADMIN"]), grantedAt: iso });

// ---- phase 3.2b: prices linked to the dollar or gold
const rateCode = z.enum(["USD", "GOLD18"]);
const appliedRate = z.object({ rateToman: z.number(), appliedAt: iso });
export const currentRatesDto = z.object({ USD: appliedRate.nullable(), GOLD18: appliedRate.nullable() });
export const priceLinkDto = z.object({
  productId: z.string(),
  variantId: z.string().nullable(),
  kind: z.enum(["USD", "GOLD"]),
  usdCents: z.number().nullable().describe("dollar amount in cents (kind USD)"),
  weightMg: z.number().nullable().describe("gold weight in milligrams (kind GOLD)"),
  wageBp: z.number().describe("labour, basis points (900 = 9%)"),
  profitBp: z.number(),
  taxBp: z.number(),
  stoneToman: z.number(),
  roundingToman: z.number(),
  status: z.enum(["OK", "OUT_OF_RANGE"]),
  lastPriceToman: z.number().nullable(),
  lastRateAt: iso.nullable(),
});
export const rateRowDto = z.object({
  id: z.string(),
  code: rateCode,
  rateToman: z.number(),
  source: z.string(),
  observedAt: iso,
  status: z.enum(["APPLIED", "PENDING", "REJECTED"]),
  decidedById: z.string().nullable(),
  decidedAt: iso.nullable(),
  createdAt: iso,
});
const currentRateWithAge = z.object({ rateToman: z.number(), appliedAt: iso, stale: z.boolean() });
export const rateFetchStatusDto = z.object({
  attemptedAt: iso,
  ok: z.boolean(),
  reason: z.enum(RATE_FETCH_FAILURES).nullable().describe("why nothing usable came back (never the provider's text)"),
  trigger: z.enum(["schedule", "manual"]),
  fetched: z.array(z.enum(RATE_CODES)),
  applied: z.array(z.enum(RATE_CODES)),
  held: z.array(z.enum(RATE_CODES)).describe("waiting for a super admin's confirmation"),
  rejected: z.array(z.enum(RATE_CODES)).describe("implausible readings"),
});
export const platformRatesDto = z.object({
  provider: z.enum(["off", "manual", "navasan"]),
  current: z.object({ USD: currentRateWithAge.nullable(), GOLD18: currentRateWithAge.nullable() }),
  pending: z.array(rateRowDto),
  history: z.array(rateRowDto),
  lastFetch: rateFetchStatusDto.nullable().describe("the last fetch from the provider (hourly job or 'fetch now'); null = never"),
});

export const platformSettingsDto = z.object({ sms: smsSettingsSchema, payment: paymentSettingsSchema, ai: aiSettingsSchema, rates: ratesSettingsSchema, registration: registrationSettingsSchema, pilot: pilotSettingsSchema });
const secretStateDto = z.object({ configured: z.boolean(), hint: z.string().nullable(), updatedAt: iso.nullable() });
// ---- MVP item 2: pilot access controls
export const inviteDto = z.object({ id: z.string(), note: z.string(), createdAt: iso, expiresAt: iso, usedBy: z.string().nullable(), status: z.enum(["active", "used", "expired", "revoked"]) });
export const platformUserDto = z.object({ id: z.string(), username: z.string(), name: z.string(), createdAt: iso, recoveredAt: iso.nullable(), isPlatformAdmin: z.boolean(), stores: z.number().int() });

export const platformSettingsViewDto = z.object({
  settings: platformSettingsDto,
  secrets: z.object({ "sms.kavenegar.api_key": secretStateDto, "payment.zarinpal.merchant_id": secretStateDto, "ai.api_key": secretStateDto, "rates.navasan.api_key": secretStateDto }),
  encryptionReady: z.boolean(),
  sandboxAllowed: z.boolean().describe("false in production (APP_ENV=production): payment sandbox mode is refused and never applied"),
});

/** The v1 error body (phase 2.5): a fixed status-level `code`, a fixed Persian `message`, optional details. Never a stack. */
export const apiErrorV1 = z.object({
  error: z.object({
    code: z.string().describe("e.g. NOT_FOUND, VALIDATION_FAILED, RATE_LIMITED"),
    message: z.string().describe("fixed Persian text per code"),
    reason: z.string().optional().describe("finer machine-readable cause, e.g. a domain error name"),
    fieldErrors: z.record(z.string(), z.array(z.string())).optional(),
    retryAfterSeconds: z.number().optional(),
    details: z.unknown().optional(),
  }),
  requestId: z.string().optional(),
});
export type ApiErrorV1 = z.infer<typeof apiErrorV1>;

// ---- compile-time pinning to the wire types (both directions) ----
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Assert<T extends true> = T;
type I<S extends z.ZodType> = z.infer<S>;
export type _Pins = [
  Assert<Same<I<typeof storeDto>, D.StoreDto>>,
  Assert<Same<I<typeof templateOptionDto>, D.TemplateOptionDto>>,
  Assert<Same<I<typeof onboardingFactDto>, D.OnboardingFactDto>>,
  Assert<Same<I<typeof categoryDto>, D.CategoryDto>>,
  Assert<Same<I<typeof productDto>, D.ProductDto>>,
  Assert<Same<I<typeof productListDto>, D.ProductListDto>>,
  Assert<Same<I<typeof editResultDto>, D.EditResultDto>>,
  Assert<Same<I<typeof pageSummaryDto>, D.PageSummaryDto>>,
  Assert<Same<I<typeof pageEditorViewDto>, D.PageEditorViewDto>>,
  Assert<Same<I<typeof publishResultDto>, D.PublishResultDto>>,
  Assert<Same<I<typeof publishStateDto>, D.PublishStateDto>>,
  Assert<Same<I<typeof versionDto>, D.VersionDto>>,
  Assert<Same<I<typeof subdomainStateDto>, D.SubdomainStateDto>>,
  Assert<Same<I<typeof draftPreviewDto>, D.DraftPreviewDto>>,
  Assert<Same<I<typeof liveStoreDto>, D.LiveStoreDto>>,
  Assert<Same<I<typeof publicStoreDto>, D.PublicStoreDto>>,
  Assert<Same<I<typeof sessionUserDto>, D.SessionUserDto>>,
  Assert<Same<I<typeof teamDto>, D.TeamDto>>,
  Assert<Same<I<typeof myInvitationDto>, D.MyInvitationDto>>,
  Assert<Same<I<typeof sharedStoreDto>, D.SharedStoreDto>>,
  Assert<Same<I<typeof auditEventDto>, D.AuditEventDto>>,
  Assert<Same<I<typeof secretListDto>, D.SecretListDto>>,
];

// ---- phase 3.6: order SMS
const smsKind = z.enum(["SHOPPER_PLACED", "SHOPPER_SHIPPED", "SHOPPER_CANCELLED", "SHOPPER_EXPIRED", "SHOPPER_RECEIPT_REJECTED", "MERCHANT_NEW_ORDER", "MERCHANT_RECEIPT"]);
export const storeSmsSettingsViewDto = z.object({
  enabled: z.boolean().describe("this store sends order SMS"),
  merchantPhone: z.string().nullable().describe("E.164; the merchant's new-order and receipt SMS go here"),
  platformEnabled: z.boolean(),
  monthlyCap: z.number(),
  usedThisMonth: z.number(),
  available: z.array(smsKind).describe("messages the platform has a template for"),
});

// ---- phase 5.1: discount codes
export const discountDto = z.object({
  id: z.string(),
  code: z.string(),
  title: z.string(),
  type: z.enum(["PERCENT", "FIXED", "FREE_SHIPPING"]),
  value: z.number(),
  maxDiscount: z.number().nullable(),
  minOrder: z.number().nullable(),
  startsAt: z.string().nullable(),
  endsAt: z.string().nullable(),
  usageLimit: z.number().nullable(),
  perCustomerLimit: z.number().nullable(),
  firstOrderOnly: z.boolean(),
  scope: z.enum(["ALL", "PRODUCTS", "CATEGORIES"]),
  scopeIds: z.array(z.string()),
  active: z.boolean(),
  used: z.number().describe("uses by orders that are not cancelled or expired"),
  createdAt: z.string(),
});

// ---- ADR 0003 (G2): platform store suspension
const suspensionReason = z.enum(["FRAUD", "PROHIBITED_GOODS", "PHISHING_OR_IMPERSONATION", "LEGAL_ORDER", "PAYMENT_PROVIDER_REQUEST", "CUSTOMER_COMPLAINTS", "SECURITY_INCIDENT", "OTHER"]);
export const storeSuspensionDto = z.object({
  id: z.string(),
  reason: suspensionReason,
  publicMessage: z.string().describe("shown to the store's staff"),
  internalNote: z.string().describe("platform admins only"),
  merchantStatusAtStart: storeStatus,
  suspendedById: z.string().nullable(),
  suspendedAt: iso,
  liftedById: z.string().nullable(),
  liftedAt: iso.nullable(),
  liftNote: z.string().nullable(),
});
export const merchantSuspensionDto = z.object({
  suspended: z.boolean(),
  publicMessage: z.string().nullable().describe("the platform's message to the store (never the reason details or internal notes)"),
  since: iso.nullable(),
});

export const ticketStatusDto = z.enum(["OPEN", "ANSWERED", "CLOSED"]);
export const ticketDto = z.object({ id: z.string(), subject: z.string(), status: ticketStatusDto, messageCount: z.number().int(), lastMessageAt: iso, createdAt: iso });
export const ticketMessageDto = z.object({ id: z.string(), from: z.enum(["SELLER", "STAFF"]), authorName: z.string().nullable().describe("the merchant's own name; always null for staff"), body: z.string(), createdAt: iso });
export const ticketDetailDto = ticketDto.extend({ messages: z.array(ticketMessageDto) });
export const staffTicketDto = ticketDto.extend({ storeId: z.string(), storeName: z.string() });
export const staffTicketDetailDto = ticketDetailDto.extend({ storeId: z.string(), storeName: z.string() });

export const reviewStatusDto = z.enum(["PENDING", "APPROVED", "REJECTED"]);
export const publicReviewDto = z.object({ id: z.string(), authorName: z.string(), rating: z.number().int(), body: z.string(), reply: z.string().nullable(), createdAt: iso });
export const publicReviewsDto = z.object({ summary: z.object({ count: z.number().int(), average: z.number().nullable() }), reviews: z.array(publicReviewDto) });
export const storeReviewDto = publicReviewDto.extend({ productId: z.string(), productName: z.string(), status: reviewStatusDto });

export const blogPostSummaryDto = z.object({ id: z.string(), title: z.string(), slug: z.string(), excerpt: z.string(), status: z.enum(["DRAFT", "PUBLISHED"]), publishedAt: iso.nullable(), createdAt: iso, updatedAt: iso });
export const blogPostDto = blogPostSummaryDto.extend({ body: z.string() });

export const planDto = z.object({
  id: z.string(), name: z.string(), description: z.string(), priceToman: z.number().int(), durationDays: z.number().int(), maxProducts: z.number().int(), maxStaff: z.number().int(), active: z.boolean(),
  tier: z.string().describe("plans with the same tier are one offer in several periods; empty = a plan of its own"),
  tagline: z.string(),
  features: z.array(z.enum(PLAN_FEATURE_KEYS as [PlanFeature, ...PlanFeature[]])).describe("keys of PLAN_FEATURES: what the plan's card lists"),
  compareAtToman: z.number().int().nullable().describe("a real former price, shown struck through"),
  highlight: z.boolean().describe("shown as the most popular"),
  sortOrder: z.number().int(),
});
export const subscriptionDto = z.object({ planName: z.string(), startsAt: iso, endsAt: iso });
export const subscriptionStateDto = z.discriminatedUnion("kind", [z.object({ kind: z.literal("none") }), z.object({ kind: z.literal("active"), daysLeft: z.number().int() }), z.object({ kind: z.literal("expired") })]);
export const subscriptionPurchaseDto = z.object({ id: z.string(), planName: z.string(), priceToman: z.number().int(), discountToman: z.number().int(), walletUsedToman: z.number().int(), cashToman: z.number().int(), periodStart: iso, periodEnd: iso, note: z.string(), createdAt: iso });
export const walletEntryDto = z.object({ id: z.string(), amountToman: z.number().int(), balanceAfter: z.number().int(), kind: z.enum(["REFERRAL_REWARD", "PURCHASE", "ADMIN_ADJUST", "TOPUP", "REFUND"]), note: z.string(), createdAt: iso });
export const referralDto = z.object({ id: z.string(), status: z.enum(["PENDING", "REWARDED"]), rewardToman: z.number().int(), createdAt: iso, rewardedAt: iso.nullable() });
export const platformPaymentDto = z.object({
  id: z.string(), purpose: z.enum(["PURCHASE", "TOPUP"]), planName: z.string().nullable(), priceToman: z.number().int(), discountToman: z.number().int(), walletHeldToman: z.number().int(),
  amountToman: z.number().int().describe("what the gateway charges"), status: z.enum(["CREATED", "PAID", "FAILED", "EXPIRED", "LATE_CREDITED"]), refId: z.string().nullable(), createdAt: iso, paidAt: iso.nullable(),
});
export const storeBillingDto = z.object({
  gatewayReady: z.boolean().describe("the platform's gateway can take a payment now"),
  openPayment: platformPaymentDto.nullable().describe("a payment not finished yet (at most one per store)"),
  payments: z.array(platformPaymentDto).describe("the latest gateway payments, newest first"),
  subscription: subscriptionDto.nullable(), state: subscriptionStateDto, plans: z.array(planDto), purchases: z.array(subscriptionPurchaseDto), referralDiscountPercent: z.number().int().describe("the invitation discount still waiting for the first purchase, in percent (0 = none)"),
  limits: z.object({ maxProducts: z.number().int(), maxStaff: z.number().int() }).describe("what the store may hold now: the plan's while its period runs, otherwise the free limits"),
  free: z.boolean().describe("no running subscription: the free limits apply"),
  usage: z.object({ products: z.number().int(), staff: z.number().int().describe("members plus pending invitations (the owner is not counted)") }),
  walletToman: z.number().int().describe("the wallet balance (used first when buying a plan)"),
});
export const payResultDto = z.discriminatedUnion("status", [
  z.object({ status: z.literal("activated"), purchase: subscriptionPurchaseDto, quote: z.object({ price: z.number().int(), discount: z.number().int(), due: z.number().int(), walletUsed: z.number().int(), cash: z.number().int(), reward: z.number().int() }), subscription: subscriptionDto }),
  z.object({ status: z.literal("redirect"), url: z.string().describe("the gateway page to send the buyer to"), payment: platformPaymentDto }),
]);
export const topupResultDto = z.object({ status: z.literal("redirect"), url: z.string(), payment: platformPaymentDto });
export const platformPaymentReturnDto = z.object({ outcome: z.enum(["paid", "failed", "pending"]), payment: platformPaymentDto });
export const walletDto = z.object({ balanceToman: z.number().int(), entries: z.array(walletEntryDto), gatewayReady: z.boolean().describe("a top-up through the gateway can be started now") });
export const referralInfoDto = z.object({ code: z.string(), percent: z.number().int(), referrals: z.array(referralDto), referredBy: referralDto.nullable() });
export const staffStoreBillingDto = z.object({ storeId: z.string(), storeName: z.string(), subscription: subscriptionDto.nullable(), state: subscriptionStateDto, purchases: z.array(subscriptionPurchaseDto), wallet: walletDto.omit({ gatewayReady: true }), code: z.string(), referrals: z.array(referralDto), referredBy: referralDto.nullable(), plans: z.array(planDto) });
export const purchaseResultDto = z.object({
  purchase: subscriptionPurchaseDto,
  quote: z.object({ price: z.number().int(), discount: z.number().int(), due: z.number().int(), walletUsed: z.number().int(), cash: z.number().int(), reward: z.number().int() }),
  subscription: subscriptionDto,
});

const dashRow = z.object({ newStores: z.number().int(), newUsers: z.number().int(), tickets: z.number().int(), revenue: z.number().int(), purchases: z.number().int() });
export const platformDashboardDto = z.object({
  days: z.union([z.literal(7), z.literal(30), z.literal(90)]),
  from: z.string(),
  to: z.string(),
  series: z.array(dashRow.extend({ day: z.string() })),
  totals: z.object({ current: dashRow, previous: dashRow }),
  figures: z.object({ users: z.number().int(), stores: z.number().int(), publishedStores: z.number().int(), suspendedStores: z.number().int(), openTickets: z.number().int(), answeredTickets: z.number().int(), activeSubscriptions: z.number().int(), expiringSoon: z.number().int(), walletOutstandingToman: z.number().int() }),
});
export const platformAccountDto = z.object({ id: z.string(), username: z.string(), name: z.string(), createdAt: iso, stores: z.number().int(), isPlatformAdmin: z.boolean() });
export const platformAccountDetailDto = platformAccountDto.extend({
  recoveredAt: iso.nullable(),
  memberships: z.number().int().describe("stores the account works in as staff"),
  ownedStores: z.array(z.object({ id: z.string(), name: z.string(), status: z.string(), suspended: z.boolean(), createdAt: iso })),
});
export const platformStoreDetailDto = z.object({
  id: z.string(), name: z.string(), status: z.string(), suspended: z.boolean(), createdAt: iso, publishedAt: iso.nullable(),
  owner: z.object({ id: z.string(), username: z.string(), name: z.string() }),
  subdomain: z.string().nullable(),
  theme: z.object({ key: z.string(), version: z.number().int() }),
  counts: z.object({ productsActive: z.number().int(), productsOther: z.number().int(), orders: z.number().int(), ordersLast30Days: z.number().int(), customers: z.number().int(), members: z.number().int(), pendingReviews: z.number().int(), publishedPosts: z.number().int(), openTickets: z.number().int() }),
  subscription: z.object({ planName: z.string(), endsAt: iso }).nullable(),
  walletBalanceToman: z.number().int(),
  referredByPending: z.boolean(),
});
export const platformActivityDto = z.object({ id: z.string(), action: z.string(), group: z.string().nullable(), actor: z.string().nullable().describe("username of the staff member"), targetType: z.string().nullable(), targetId: z.string().nullable(), metadata: z.unknown(), createdAt: iso });

// ---- custom domains (D-DOMAINS)
export const customDomainDto = z.object({
  host: z.string(),
  /** How it is connected: our nameservers (we host the zone) or the merchant's own DNS records. */
  mode: z.enum(["records", "nameservers"]),
  status: z.enum(["pending", "active"]),
  /** The ownership record the merchant adds (TXT). */
  verify: z.object({ name: z.string(), value: z.string() }),
  /** Where the host must point: a CNAME to the store's subdomain, or (for a bare domain) A records with these IPs. */
  routing: z.object({ cnameTarget: z.string().nullable(), ips: z.array(z.string()) }),
  verifiedAt: z.string().nullable(),
  checkedAt: z.string().nullable(),
  problem: z.enum(["txt_missing", "not_pointing", "ns_missing", "dns_error"]).nullable(),
  createdAt: z.string(),
  /** Mode "nameservers": the nameservers to set at the registrar, and the records we serve (null when the zone could not be read). */
  zone: z.object({ nameservers: z.array(z.string()), records: z.array(z.object({ name: z.string(), type: z.string(), content: z.string() })).nullable() }).nullable(),
});
export const storeDomainStateDto = z.object({
  /** The store's platform address (null before a subdomain is chosen). */
  subdomainHost: z.string().nullable(),
  custom: customDomainDto.nullable(),
  /** Where shoppers land: the verified custom domain, else the subdomain (null when neither exists). */
  canonicalOrigin: z.string().nullable(),
  /** Our nameservers when the platform hosts DNS (mode "nameservers" can be chosen); null when it does not. */
  nameservers: z.array(z.string()).nullable(),
});
export const hostRouteDto = z.object({ label: z.string(), canonicalHost: z.string() });
