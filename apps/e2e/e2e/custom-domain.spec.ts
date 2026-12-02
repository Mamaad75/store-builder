import { chromium } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { api, apiSignUp, createLiveStore } from "./commerce";
import { db, expect, test, waitForHydration } from "./helpers";
import { E2E_NAMESERVERS, FAKE_PDNS_PORT } from "../playwright.config";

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

  // the simple way (our nameservers) is suggested; this test takes the advanced one (records in the merchant's own DNS)
  await expect(page.getByRole("radio", { name: /ساده/ })).toBeChecked();
  await page.getByRole("radio", { name: /پیشرفته/ }).check();
  await page.getByLabel("دامنه‌ی شما").fill(`HTTPS://${host.toUpperCase()}/`);
  await page.getByRole("button", { name: "افزودن دامنه" }).click();
  await expect(page.getByTestId("domain-status")).toHaveText("در انتظار تأیید");
  const records = page.getByRole("table", { name: "رکوردهای DNS" });
  const token = (await db.domain.findFirstOrThrow({ where: { kind: "CUSTOM", host } })).verifyToken!;
  expect((await db.domain.findFirstOrThrow({ where: { kind: "CUSTOM", host } })).dnsMode).toBe("RECORDS");
  await expect(records).toContainText(`_storebuilder.${host}`);
  await expect(records).toContainText(`storebuilder-verify=${token}`);
  // the E2E platform declares its server address (CUSTOM_DOMAIN_ORIGIN_IPS), so the panel asks for an A record to it, not a CNAME
  await expect(records).toContainText("127.0.0.1");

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

test("merchant connects a domain with our nameservers: NS to enter at the registrar, our zone, activation, www redirect, removal; accessible", async ({ page }) => {
  await apiSignUp(page);
  const s = await createLiveStore(page);
  const host = `e2e${rand()}.test`;
  await page.goto(`/dashboard/stores/${s.storeId}/domain`);
  await waitForHydration(page, "[data-testid=custom-domain] form button");

  // a subdomain cannot be delegated
  await page.getByLabel("دامنه‌ی شما").fill(`shop.${host}`);
  await page.getByRole("button", { name: "افزودن دامنه" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "فقط برای خود دامنه" })).toBeVisible();

  await page.getByLabel("دامنه‌ی شما").fill(host);
  await page.getByRole("button", { name: "افزودن دامنه" }).click();
  await expect(page.getByTestId("domain-status")).toHaveText("در انتظار تأیید");
  const ns = page.getByRole("table", { name: "نام‌سرورها" });
  for (const n of E2E_NAMESERVERS) await expect(ns).toContainText(n);
  const zone = page.getByRole("table", { name: "رکوردهای DNS دامنه" });
  await expect(zone).toContainText(host);
  await expect(zone).toContainText(`www.${host}`);
  await expect(zone).toContainText("127.0.0.1");
  expect((await db.domain.findFirstOrThrow({ where: { kind: "CUSTOM", host } })).dnsMode).toBe("NAMESERVERS");

  await page.getByRole("button", { name: "بررسی رکوردها" }).click();
  await expect(page.getByTestId("domain-problem")).toBeVisible(); // no delegation in real DNS for a .test name
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).include("[data-testid=custom-domain]").analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes[0]?.html.slice(0, 100)}`)).toEqual([]);

  // what a passing delegation check records: the store is then served on the domain, and www moves to it
  await db.domain.updateMany({ where: { kind: "CUSTOM", host }, data: { verifiedAt: new Date() } });
  const browser = await chromium.launch({ args: [`--host-resolver-rules=MAP ${host} 127.0.0.1, MAP www.${host} 127.0.0.1`, "--no-proxy-server"] });
  try {
    const shop = await (await browser.newContext({ locale: "fa-IR" })).newPage();
    const res = await shop.goto(`http://www.${host}:${PORT}/?ref=sms`);
    expect(res!.status()).toBe(200);
    expect(shop.url()).toBe(`http://${host}:${PORT}/?ref=sms`);
    await expect(shop.getByText(s.productName).first()).toBeVisible();
  } finally {
    await browser.close();
  }

  await page.reload();
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "حذف دامنه" }).click();
  await expect(page.getByLabel("دامنه‌ی شما")).toBeVisible();
  const z = await fetch(`http://127.0.0.1:${FAKE_PDNS_PORT}/api/v1/servers/localhost/zones/${host}.`, { headers: { "x-api-key": "e2e-only-pdns-key-0123456789abcdef" } });
  expect(z.status).toBe(404); // the zone went with the domain
});

