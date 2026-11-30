import { AxeBuilder } from "@axe-core/playwright";
import { apiSignUp, createLiveStore } from "./commerce";
import { db, expect, test, waitForHydration } from "./helpers";

/** The shared table on a real list: pages over a newest-first cursor (forward and back), search, the phone card layout, accessibility. */
test("shared table: customers — next/previous pages, search by mobile or name, phone cards, accessible", async ({ page }) => {
  await apiSignUp(page);
  const s = await createLiveStore(page);
  const base = Date.now() - 1000 * 60 * 60;
  await db.customer.createMany({
    data: Array.from({ length: 55 }, (_, i) => ({
      storeId: s.storeId,
      phone: `+98912${String(3000000 + i)}`,
      name: i === 7 ? "نسترن کیانی" : `مشتری ${i + 1}`,
      createdAt: new Date(base + i * 1000),
    })),
  });
  await page.goto(`/dashboard/stores/${s.storeId}/customers`);
  const table = page.getByRole("table", { name: "مشتری‌ها" });
  const rows = table.getByRole("row");
  await expect(rows).toHaveCount(51); // header + 50
  await expect(rows.nth(1)).toContainText("مشتری 55"); // newest first

  await page.getByRole("button", { name: "صفحهٔ بعد" }).click();
  await expect(rows).toHaveCount(6); // header + the 5 oldest
  await expect(page.getByText("صفحهٔ ۲")).toBeVisible();
  await expect(page.getByRole("button", { name: "صفحهٔ بعد" })).toBeDisabled();
  await page.getByRole("button", { name: "صفحهٔ قبل" }).click();
  await expect(rows).toHaveCount(51);
  await expect(page.getByText("صفحهٔ ۱")).toBeVisible();

  const box = page.getByRole("textbox", { name: "جست‌وجو: نام یا بخشی از موبایل" });
  await box.fill("۰۹۱۲۳۰۰۰۰۰۷");
  await box.press("Enter");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(1)).toContainText("نسترن کیانی");
  await box.fill("نسترن");
  await box.press("Enter");
  await expect(rows).toHaveCount(2);
  await box.fill("کسی که نیست");
  await box.press("Enter");
  await expect(page.getByTestId("table-empty")).toContainText("مشتری‌ای با این نام یا موبایل پیدا نشد");
  await page.getByRole("button", { name: "پاک کردن جست‌وجو" }).click();
  await expect(rows).toHaveCount(51);

  await waitForHydration(page, "table");
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).include('section[aria-label="مشتری‌ها"]').analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes[0]?.html.slice(0, 100)}`)).toEqual([]);

  // phones: one card per row, labels beside the values, no sideways scroll
  await page.setViewportSize({ width: 360, height: 760 });
  await expect(table.locator("thead")).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test("shared tabs: order status tabs are a keyboard-operable tablist", async ({ page }) => {
  await apiSignUp(page);
  const s = await createLiveStore(page);
  await page.goto(`/dashboard/stores/${s.storeId}/orders`);
  const tabs = page.getByRole("tablist", { name: "وضعیت سفارش" });
  await waitForHydration(page, '[role="tab"]');
  await expect(tabs.getByRole("tab", { name: "همه" })).toHaveAttribute("aria-selected", "true");
  await tabs.getByRole("tab", { name: "همه" }).focus();
  await page.keyboard.press("ArrowLeft"); // RTL: the next tab is to the left
  await expect(tabs.getByRole("tab", { name: "در انتظار پرداخت" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(tabs.getByRole("tab", { name: "در انتظار پرداخت" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("orders-empty")).toContainText("سفارشی با این وضعیت نیست");
});
