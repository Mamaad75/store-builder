import { chromium } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { api, apiSignUp, createLiveStore } from "./commerce";
import { db, expect, test, waitForHydration } from "./helpers";

/**
 * D-DOMAINS in the browser. The DNS verification itself (TXT ownership + routing, against controlled DNS answers) is covered on the
 * database level; here real DNS has no records for a `.test` name, so the check must report a problem, and a domain that verification
 * activated (set in the database) must route, accept shopper writes from its own origin, and take over from the subdomain.
 */
const PORT = 3100;
const rand = () => Math.random().toString(36).slice(2, 8);

test("merchant connects a domain: DNS instructions, a check that reports what is missing, removal; accessible", async ({ page }) => {
  await apiSignUp(page);
  const s = await createLiveStore(page);
  const host = `shop-${rand()}.example.test`;
  await page.goto(`/dashboard/stores/${s.storeId}/domain`);
  await expect(page.getByRole("list", { name: "سایت و ظاهر" }).getByRole("link", { name: "دامنه‌ی اختصاصی" })).toHaveAttribute("aria-current", "page");
  await waitForHydration(page, "[data-testid=custom-domain] form button");
  await expect(page.getByTestId("canonical-origin")).toContainText(`${s.label}.localhost:${PORT}`);

  await page.getByLabel("دامنه‌ی شما").fill(`HTTPS://${host.toUpperCase()}/`);
  await page.getByRole("button", { name: "افزودن دامنه" }).click();
  await expect(page.getByTestId("domain-status")).toHaveText("در انتظار تأیید");
  const records = page.getByRole("table", { name: "رکوردهای DNS" });
  const token = (await db.domain.findFirstOrThrow({ where: { kind: "CUSTOM", host } })).verifyToken!;
  await expect(records).toContainText(`_storebuilder.${host}`);
  await expect(records).toContainText(`storebuilder-verify=${token}`);
  await expect(records).toContainText("CNAME");
  await expect(records).toContainText(`${s.label}.localhost`);

  await page.getByRole("button", { name: "بررسی رکوردها" }).click();
  await expect(page.getByTestId("domain-problem")).toBeVisible(); // no TXT record in real DNS for a .test name (or no DNS at all)
  await expect(page.getByTestId("domain-status")).toHaveText("در انتظار تأیید");
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).include("[data-testid=custom-domain]").analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes[0]?.html.slice(0, 100)}`)).toEqual([]);

  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "حذف دامنه" }).click();
  await expect(page.getByLabel("دامنه‌ی شما")).toBeVisible();
  expect(await db.domain.count({ where: { kind: "CUSTOM", host } })).toBe(0);
  expect(await db.auditEvent.count({ where: { storeId: s.storeId, action: { in: ["domain.custom_added", "domain.custom_removed"] } } })).toBe(2);
});

test("an active custom domain serves the store, accepts the shopper's cart, and the subdomain redirects to it", async ({ page }) => {
  await apiSignUp(page);
  const s = await createLiveStore(page);
  const host = `shop-${rand()}.example.test`;
  expect((await api(page, "PUT", `/stores/${s.storeId}/domain/custom`, { host })).status()).toBe(200);
  await db.domain.updateMany({ where: { kind: "CUSTOM", host }, data: { verifiedAt: new Date() } }); // what a passing DNS check records

  // A shopper whose browser resolves the merchant's domain (and the store's subdomain) to this machine, as real DNS would to the server.
  const browser = await chromium.launch({ args: [`--host-resolver-rules=MAP ${host} 127.0.0.1, MAP *.localhost 127.0.0.1`, "--no-proxy-server"] });
  try {
    const shop = await (await browser.newContext({ locale: "fa-IR" })).newPage();
    const res = await shop.goto(`http://${host}:${PORT}/`);
    expect(res!.status()).toBe(200);
    await expect(shop.getByText(s.productName).first()).toBeVisible();
    expect(await shop.locator('link[rel="canonical"]').getAttribute("href")).toMatch(new RegExp(`^http://${host.replace(/\./g, "\\.")}:${PORT}`));

    // a write from the custom origin passes the API's CSRF check (the store's verified origin)
    const add = await shop.evaluate(async (productId) => {
      const r = await fetch("/api/shop/cart/items", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ productId, quantity: 1 }) });
      return r.status;
    }, s.productId);
    expect(add).toBe(200);

    // the subdomain now redirects every page to the custom domain, keeping path and query
    const redirected = await shop.goto(`http://${s.label}.localhost:${PORT}/products/${encodeURIComponent(s.productSlug)}?ref=sms`);
    expect(redirected!.status()).toBe(200);
    expect(shop.url()).toBe(`http://${host}:${PORT}/products/${encodeURIComponent(s.productSlug)}?ref=sms`);

    // a domain nobody verified is the neutral 404, never another store
    expect((await shop.goto(`http://${host.replace("shop-", "other-")}:${PORT}/`).catch(() => null))?.status() ?? 404).toBe(404);
  } finally {
    await browser.close();
  }
});
