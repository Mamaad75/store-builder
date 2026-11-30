import { AxeBuilder } from "@axe-core/playwright";
import { PASSWORD, createStoreViaUi, db, expect, login, loginAndWaitForDashboard, signUpAndIn, test } from "./helpers";

test.afterAll(() => db.$disconnect());

const NEW_PASSWORD = "a-brand-new-pass-9";

test.describe("account page", () => {
  test("changing the password needs the current one, then ends every session", async ({ page }) => {
    const username = await signUpAndIn(page);
    await page.goto("/dashboard/account");
    await page.fill("input[name=currentPassword]", "wrong-password-1");
    await page.fill("input[name=newPassword]", NEW_PASSWORD);
    await page.click("button:has-text('تغییر رمز عبور')");
    await expect(page.getByText("رمز عبور فعلی نادرست است")).toBeVisible();
    expect((await db.user.findUniqueOrThrow({ where: { username } })).authVersion).toBe(0);

    await page.fill("input[name=currentPassword]", PASSWORD);
    await page.fill("input[name=newPassword]", NEW_PASSWORD);
    await page.click("button:has-text('تغییر رمز عبور')");
    await page.waitForURL(/\/login\?notice=password-changed/);
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);

    await login(page, username, PASSWORD);
    await expect(page).toHaveURL(/\/login/);
    await login(page, username, NEW_PASSWORD);
    await page.waitForURL(/\/dashboard/);
  });

  test("'sign out everywhere' ends this and every other session, and the password still works", async ({ page, browser, ip }) => {
    const username = await signUpAndIn(page);
    const other = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": ip } });
    const op = await other.newPage();
    await loginAndWaitForDashboard(op, username);

    await page.goto("/dashboard/account");
    await page.click("button:has-text('خروج از همه دستگاه‌ها')");
    await page.waitForURL(/\/login\?notice=signed-out-everywhere/);
    await op.goto("/dashboard");
    await expect(op).toHaveURL(/\/login/);
    await other.close();
    await login(page, username, PASSWORD);
    await page.waitForURL(/\/dashboard/);
  });

  test("the account page needs a session", async ({ request, baseURL }) => {
    const res = await request.get(`${baseURL}/dashboard/account`, { maxRedirects: 0 });
    expect(res.status()).toBe(307);
  });
});

test.describe("landing, legal, errors and accessibility", () => {
  test("the landing page is indexable, has one h1, links to sign-up and the legal pages", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("html")).toHaveAttribute("lang", "fa");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "index, follow");
    await expect(page.getByRole("main")).toBeVisible();
    await page.getByRole("link", { name: "ثبت‌نام" }).first().click();
    await expect(page).toHaveURL(/\/register/);
    await page.goto("/");
    await page.getByRole("link", { name: "شرایط استفاده" }).click();
    await expect(page).toHaveURL(/\/terms/);
    await expect(page.getByTestId("legal-draft")).toBeVisible();
    await expect(page.locator("h1")).toHaveCount(1);
    await page.goto("/privacy");
    await expect(page.getByTestId("legal-draft")).toBeVisible();
  });

  test("a signed-in person sees a way back to the dashboard on the landing page, and /login and /register send them there", async ({ page }) => {
    await signUpAndIn(page);
    await page.goto("/");
    await expect(page.getByTestId("landing-signed-in")).toBeVisible();
    await expect(page.getByRole("navigation", { name: "حساب کاربری" }).getByRole("link", { name: "ورود" })).toHaveCount(0);
    await page.getByTestId("landing-dashboard").click();
    await page.waitForURL(/\/dashboard$/);
    await page.goto("/login");
    await page.waitForURL(/\/dashboard$/);
    await page.goto("/register");
    await page.waitForURL(/\/dashboard$/);
    // A stale cookie is not a session: the landing shows the sign-in buttons and /login shows the form (no redirect loop).
    await page.context().clearCookies();
    await page.context().addCookies([{ name: "sb_session", value: "not-a-valid-token", url: page.url() }]);
    await page.goto("/");
    await expect(page.getByRole("navigation", { name: "حساب کاربری" }).getByRole("link", { name: "ورود" })).toBeVisible();
    await page.goto("/login");
    await expect(page.locator("input[name=username]")).toBeVisible();
  });

  test("an unknown page is a real 404 with a way back", async ({ page }) => {
    const res = await page.goto("/no-such-page");
    expect(res!.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("صفحه پیدا نشد");
    await expect(page.getByRole("link", { name: "بازگشت به صفحه اصلی" })).toBeVisible();
  });

  test("the legal pages are not served on a store host", async ({ request }) => {
    for (const p of ["/terms", "/privacy"]) {
      const res = await request.get(`http://127.0.0.1:3100${p}`, { headers: { host: "evil.com" }, failOnStatusCode: false });
      expect(res.status()).toBe(404);
    }
  });

  test("the dashboard has a skip link as the first tab stop, a main landmark and a labelled nav", async ({ page }) => {
    await signUpAndIn(page);
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "پرش به محتوای اصلی" });
    await expect(skip).toBeFocused();
    await expect(skip).toBeVisible();
    await skip.press("Enter");
    await expect(page).toHaveURL(/#main$/);
    await expect(page.getByRole("main")).toHaveCount(1);
    await expect(page.getByRole("navigation", { name: "منوی حساب" })).toBeVisible();
  });

  test("every public auth form control has an accessible name", async ({ page }) => {
    for (const [path, labels] of [["/login", ["نام کاربری", "رمز عبور"]], ["/register", ["نام", "نام کاربری", "رمز عبور"]]] as const) {
      await page.goto(path);
      for (const l of labels) await expect(page.getByLabel(l, { exact: false }).first(), `${path} ${l}`).toBeVisible();
      await expect(page.locator("h1")).toHaveCount(1);
    }
  });
});

test.describe("onboarding checklist", () => {
  test("follows the merchant's progress and links into the right place", async ({ page }) => {
    await signUpAndIn(page);
    const box = page.getByTestId("onboarding");
    await expect(box).toBeVisible();
    await expect(box.locator('[data-step=store]')).toHaveAttribute("data-done", "false");
    await box.getByRole("link", { name: "ساخت فروشگاه" }).click();
    await expect(page).toHaveURL(/\/dashboard\/stores\/new/);

    const storeId = await createStoreViaUi(page, "فروشگاه راهنما", "فروشگاه عمومی");
    await page.goto("/dashboard");
    await expect(box.locator('[data-step=store]')).toHaveAttribute("data-done", "true");
    await expect(box.locator('[data-step=category]')).toHaveAttribute("data-done", "false");
    await box.getByRole("link", { name: "افزودن دسته‌بندی" }).click();
    await expect(page).toHaveURL(new RegExp(`/dashboard/stores/${storeId}/categories`));
  });
});

test("the top bar: the account menu shows who is signed in, links to stores and account, and works on a phone", async ({ page }) => {
  await signUpAndIn(page);
  await page.goto("/dashboard");
  // a CSS locator: while the menu is open the rest of the page is aria-hidden, which getByRole ignores
  const trigger = page.locator("button[aria-haspopup=menu]");
  const closed = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze(); // the bar itself, menu closed
  expect(closed.violations.map((v) => `${v.id}: ${v.nodes[0]?.html.slice(0, 90)}`)).toEqual([]);
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await trigger.click();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("menuitem", { name: "حساب کاربری" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "فروشگاه‌های من" })).toBeVisible();
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes[0]?.html.slice(0, 90)}`)).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menuitem", { name: "حساب کاربری" })).toBeHidden();
  await page.getByRole("button", { name: /^منوی حساب/ }).click();
  await page.getByRole("menuitem", { name: "حساب کاربری" }).click();
  await page.waitForURL(/\/dashboard\/account$/);
  // 320px: no horizontal scroll, the avatar stays reachable
  await page.setViewportSize({ width: 320, height: 640 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await expect(page.getByRole("button", { name: /^منوی حساب/ })).toBeVisible();
});

test("store admin: no platform top bar or footer; the account menu lives in the sidebar; settings has its own section list", async ({ page }) => {
  await signUpAndIn(page);
  await expect(page.getByRole("navigation", { name: "منوی حساب" })).toBeVisible(); // the store list keeps the platform bar
  await expect(page.locator("footer")).toHaveCount(0); // the footer is only on the public pages
  const storeId = await createStoreViaUi(page, "فروشگاه تنظیمات", "فروشگاه عمومی");
  await page.goto(`/dashboard/stores/${storeId}`);
  await expect(page.getByRole("navigation", { name: "منوی حساب" })).toHaveCount(0);
  await expect(page.locator("footer")).toHaveCount(0);

  const sidebar = page.getByRole("navigation", { name: "بخش‌های فروشگاه" });
  await sidebar.getByRole("button", { name: /^منوی حساب/ }).click();
  await expect(page.getByRole("menuitem", { name: "حساب کاربری" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "خروج از حساب" })).toBeVisible();
  await page.keyboard.press("Escape");

  const settingsNav = page.getByRole("navigation", { name: "بخش‌های تنظیمات" });
  await settingsNav.getByRole("link", { name: "حذف فروشگاه" }).click();
  await expect(page).toHaveURL(/#settings-danger$/);
  await expect(page.locator("#settings-danger")).toBeInViewport();
  await expect(settingsNav.getByRole("link", { name: "روش‌های پرداخت" })).toHaveAttribute("href", `/dashboard/stores/${storeId}/payments`);
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes[0]?.html.slice(0, 90)}`)).toEqual([]);

  // sign out from the sidebar on a phone (the drawer)
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "باز کردن منو" }).click();
  await page.getByRole("navigation", { name: "بخش‌های فروشگاه" }).getByRole("button", { name: /^منوی حساب/ }).click();
  await page.getByRole("menuitem", { name: "خروج از حساب" }).click();
  await expect(page).toHaveURL(/\/login/);
});
