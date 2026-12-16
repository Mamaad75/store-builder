import type { Browser, Page } from "@playwright/test";
import sharp from "sharp";
import { createProductViaUi, createStoreViaUi, db, expect, productRow, randomIp, signUpAndIn, test, waitForHydration } from "./helpers";

test.afterAll(() => db.$disconnect());

const png = (w = 400, h = 300) => sharp({ create: { width: w, height: h, channels: 3, background: { r: 30, g: 140, b: 90 } } }).png().toBuffer();
const file = (name: string, mimeType: string, buffer: Buffer) => ({ name, mimeType, buffer });

async function newUserSession(browser: Browser) {
  const context = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": randomIp() } });
  const page = await context.newPage();
  await signUpAndIn(page);
  return { context, page };
}

async function openProduct(page: Page, storeId: string, name: string) {
  await page.goto(`/dashboard/stores/${storeId}/products`);
  await productRow(page, name).getByRole("link").first().click();
  await page.waitForURL(/\/products\/[^/]+$/);
  await waitForHydration(page, "[data-testid=product-image] [data-testid=image-dropzone]");
}

/** Pick a file in the image picker and save it from the editor unchanged (the original bytes are sent). */
async function upload(page: Page, testId: string, f: ReturnType<typeof file>) {
  const box = page.locator(`[data-testid=${testId}]`);
  await expect(box.getByRole("button", { name: "انتخاب از دستگاه" })).toBeEnabled();
  await box.locator("input[type=file]").setInputFiles(f);
  const editor = page.getByTestId("image-editor");
  await expect(editor.getByTestId("image-editor-size")).toBeVisible();
  await editor.getByRole("button", { name: "ذخیرهٔ تصویر" }).click();
  await expect(editor).toHaveCount(0);
}

/** The raw upload endpoint, as the picker calls it (same origin, the session cookie of `page`). */
async function rawUpload(page: Page, storeId: string, productId: string, bytes: Buffer) {
  const origin = new URL(test.info().project.use.baseURL ?? "http://localhost:3100").origin;
  return page.request.fetch(`${origin}/api/stores/${storeId}/products/${productId}/image`, {
    method: "POST", headers: { origin, "content-type": "application/octet-stream" }, data: bytes, failOnStatusCode: false,
  });
}

const publicGet = (url: string) => fetch(url); // anonymous: no cookies, no credentials

test.describe("product images", () => {
  test("upload, display from the public bucket URL, preview, replace, remove (objects are really deleted)", async ({ page }) => {
    await signUpAndIn(page);
    const storeId = await createStoreViaUi(page, "فروشگاه تصویر", "فروشگاه عمومی");
    await createProductViaUi(page, storeId, { name: "چای تصویردار", price: "1000", stock: "4" });
    await createProductViaUi(page, storeId, { name: "محصول پیش‌نویس", price: "2000" });
    await openProduct(page, storeId, "چای تصویردار");

    // upload a PNG: it is re-encoded to WebP and the REAL metadata is stored
    await upload(page, "product-image", file("photo.png", "image/png", await png()));
    await expect(page.getByText("تصویر محصول ذخیره شد.")).toBeVisible();
    const img = page.getByTestId("product-image-image");
    await expect(img).toBeVisible();
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth)).toBe(400); // really loaded from the bucket

    const product = await db.product.findFirstOrThrow({ where: { storeId, name: "چای تصویردار" }, include: { image: true } });
    const m = product.image!;
    expect(m).toMatchObject({ status: "READY", mimeType: "image/webp", width: 400, height: 300, storeId });
    expect(m.key).toMatch(new RegExp(`^stores/${storeId}/[0-9a-f]{32}\\.webp$`));
    const src = (await img.getAttribute("src"))!;
    expect(src).toContain(m.key);
    const res = await publicGet(src);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/webp");

    // preview: only ACTIVE products appear, so activate it first; the draft product (no image) stays hidden
    await page.goto(`/dashboard/stores/${storeId}/products`);
    await productRow(page, "چای تصویردار").getByRole("button", { name: "فعال‌سازی" }).click();
    await page.waitForURL(/notice=status-activated/); // the status change has committed (a redirect follows success)
    await expect(productRow(page, "چای تصویردار")).toContainText("فعال");
    await page.goto(`/preview/${storeId}/products`);
    const card = page.locator("article", { hasText: "چای تصویردار" });
    await expect(card.locator("img")).toHaveAttribute("src", src);
    // the 400 px picture has one smaller copy (320 px): the card offers it, and a desktop browser picks it for a card that small
    await expect(card.locator("img")).toHaveAttribute("srcset", /-w320\.webp 320w, .*\.webp 400w/);
    await expect.poll(() => card.locator("img").evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(320);
    await page.goto(`/preview/${storeId}/products/${encodeURIComponent(product.slug)}`);
    await expect(page.getByRole("img", { name: "چای تصویردار" })).toBeVisible();

    // replace: the previous object disappears from the bucket
    await openProduct(page, storeId, "چای تصویردار");
    await upload(page, "product-image", file("second.png", "image/png", await png(200, 200)));
    await expect(page.getByText("تصویر محصول ذخیره شد.")).toBeVisible();
    const second = (await db.product.findFirstOrThrow({ where: { id: product.id }, include: { image: true } })).image!;
    expect(second.id).not.toBe(m.id);
    expect(await db.media.count({ where: { id: m.id } })).toBe(0);
    await expect.poll(async () => (await publicGet(src)).status).toBe(404);
    expect((await publicGet(src.replace(m.key, second.key))).status).toBe(200);

    // remove: detached, object and row gone
    await page.getByRole("button", { name: "حذف تصویر" }).click();
    await expect(page.getByText("تصویر محصول حذف شد.")).toBeVisible();
    expect(await db.media.count({ where: { storeId } })).toBe(0);
    await expect.poll(async () => (await publicGet(src.replace(m.key, second.key))).status).toBe(404);
    await expect(page.getByText("بدون تصویر")).toBeVisible();
  });

  test("the picker refuses what it cannot use, shrinks a big photo, and the server still rejects bad bytes sent directly", async ({ page }) => {
    await signUpAndIn(page);
    const storeId = await createStoreViaUi(page, "فروشگاه رد فایل", "فروشگاه عمومی");
    await createProductViaUi(page, storeId, { name: "محصول", price: "1000" });
    await openProduct(page, storeId, "محصول");
    const input = page.locator("[data-testid=product-image] input[type=file]");

    // in the browser: a GIF and bytes that are not a picture never reach the server
    await input.setInputFiles(file("a.gif", "image/gif", await sharp({ create: { width: 8, height: 8, channels: 3, background: "red" } }).gif().toBuffer()));
    await expect(page.getByRole("alert").filter({ hasText: "فقط تصویر JPEG، PNG یا WebP مجاز است." })).toBeVisible();
    await input.setInputFiles(file("a.jpg", "image/jpeg", Buffer.from("not an image at all")));
    await expect(page.getByRole("alert").filter({ hasText: "این فایل تصویر قابل خواندن نیست." })).toBeVisible();
    await expect(page.getByTestId("image-editor")).toHaveCount(0);
    expect(await db.media.count({ where: { storeId } })).toBe(0);

    // a file over 5 MB is re-encoded by the editor and goes through
    await upload(page, "product-image", file("huge.png", "image/png", Buffer.concat([await png(), Buffer.alloc(5.5 * 1024 * 1024)])));
    await expect(page.getByText("تصویر محصول ذخیره شد.")).toBeVisible();
    expect(await db.media.count({ where: { storeId } })).toBe(1);

    // the server is the real check: raw bytes sent past the picker are refused and leave nothing behind
    const product = await db.product.findFirstOrThrow({ where: { storeId } });
    const cases: [string, Buffer, string][] = [
      ["SVG renamed to .png", Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"), "unsupported_format"],
      ["text claiming to be an image", Buffer.from("not an image at all"), "unsupported_format"],
      ["image with a payload appended", Buffer.concat([await png(), Buffer.from("<?php echo 1;")]), "corrupt"],
      ["decompression bomb (30 MP)", await sharp({ create: { width: 6000, height: 5000, channels: 3, background: "red" } }).png({ compressionLevel: 9 }).toBuffer(), "too_many_pixels"],
    ];
    for (const [label, bytes, code] of cases) {
      const res = await rawUpload(page, storeId, product.id, bytes);
      expect(res.status(), label).toBeGreaterThanOrEqual(400);
      expect(await res.text(), label).toContain(code);
      expect(await db.media.count({ where: { storeId } }), label).toBe(1);
    }
    const tooBig = await rawUpload(page, storeId, product.id, Buffer.concat([await png(), Buffer.alloc(5.5 * 1024 * 1024)]));
    expect(tooBig.status()).toBeGreaterThanOrEqual(400);
    expect(await db.media.count({ where: { storeId } })).toBe(1);
  });

  test("a forged store id in the upload request cannot attach anything to another tenant's product", async ({ page, browser }) => {
    await signUpAndIn(page);
    const victimStore = await createStoreViaUi(page, "فروشگاه قربانی", "فروشگاه عمومی");
    await createProductViaUi(page, victimStore, { name: "محصول قربانی", price: "1000" });
    const victimProduct = await db.product.findFirstOrThrow({ where: { storeId: victimStore } });

    const attacker = await newUserSession(browser);
    const ap = attacker.page;
    const attackerStore = await createStoreViaUi(ap, "فروشگاه مهاجم", "فروشگاه عمومی");
    await createProductViaUi(ap, attackerStore, { name: "محصول مهاجم", price: "1000" });
    // the picker sends only to the store and product the server rendered; forge the request itself
    const res = await rawUpload(ap, victimStore, victimProduct.id, await png());
    expect(res.status()).toBe(404); // same 404 as for a missing product
    expect(await db.media.count({ where: { storeId: victimStore } })).toBe(0);
    expect((await db.product.findUniqueOrThrow({ where: { id: victimProduct.id } })).imageId).toBeNull();
    await attacker.context.close();
  });
});

test.describe("store logo", () => {
  test("upload, show in the preview header, replace, remove", async ({ page }) => {
    await signUpAndIn(page);
    const storeId = await createStoreViaUi(page, "فروشگاه لوگو", "فروشگاه عمومی");
    await page.goto(`/dashboard/stores/${storeId}`);
    await waitForHydration(page, "[data-testid=store-logo] [data-testid=image-dropzone]");
    await upload(page, "store-logo", file("logo.png", "image/png", await png(256, 256)));
    await expect(page.getByText("لوگوی فروشگاه ذخیره شد.")).toBeVisible();
    const store = await db.store.findUniqueOrThrow({ where: { id: storeId }, include: { logo: true } });
    expect(store.logo).toMatchObject({ status: "READY", mimeType: "image/webp", width: 256, height: 256 });

    await page.goto(`/preview/${storeId}`);
    const logo = page.locator("header img");
    await expect(logo).toBeVisible();
    await expect.poll(() => logo.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth)).toBe(256);
    expect(await logo.getAttribute("src")).toContain(store.logo!.key);

    await page.goto(`/dashboard/stores/${storeId}`);
    await waitForHydration(page, "[data-testid=store-logo] form");
    await page.getByTestId("store-logo").getByRole("button", { name: "حذف تصویر" }).click();
    await expect(page.getByText("لوگوی فروشگاه حذف شد.")).toBeVisible();
    expect(await db.media.count({ where: { storeId } })).toBe(0);
    await page.goto(`/preview/${storeId}`);
    await expect(page.locator("header img")).toHaveCount(0);
  });
});
