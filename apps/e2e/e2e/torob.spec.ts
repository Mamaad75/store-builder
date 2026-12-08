import { createLiveStore, apiSignUp } from "./commerce";
import { expect, test } from "./helpers";

/**
 * Torob is opt-in: the merchant connects it on «کانال‌های فروش». Only then do the store's pages carry the platform's generator tag (Torob
 * recognises the platform's stores by it), and disconnecting removes it again. The store's own host answers Torob's product API path. Only Torob can sign a valid token, so here the path must answer Torob's 401 in Torob's format; the
 * product list itself is covered by the API's DB tests with a test key.
 */
const PORT = 3100;

const TAG = '<meta name="generator" content="localhost"/>';

test("connecting Torob on «کانال‌های فروش» adds <meta name=generator>; disconnecting removes it; /torob_api/v3/products is Torob's API", async ({ page, request }) => {
  await apiSignUp(page);
  const s = await createLiveStore(page);
  const origin = `http://localhost:${PORT}`; // the store is chosen by the Host header, as Caddy passes it
  const home = async () => (await request.get(`${origin}/`, { headers: { host: `${s.label}.localhost:${PORT}` } })).text();

  expect(await home()).not.toContain(TAG); // nothing automatic

  await page.goto(`/dashboard/stores/${s.storeId}/channels`);
  const torob = page.getByTestId("channel-torob");
  await expect(torob.getByText("وصل نیست")).toBeVisible();
  await expect(page.getByTestId("channel-digikala").getByText("به‌زودی")).toBeVisible();
  await torob.getByRole("button", { name: "اتصال به ترب" }).click();
  await page.getByTestId("channel-confirm").click();
  await expect(page.getByTestId("channels-done")).toContainText("وصل شد");
  await expect(torob.getByText("وصل است")).toBeVisible();
  await expect(torob.getByText(`${s.label}.localhost:${PORT}/torob_api/v3/products`)).toBeVisible();
  expect(await home()).toContain(TAG);
  // registering the shop on Torob is the merchant's step: the card links to Torob's page, in a new tab
  await expect(torob.getByTestId("torob-register")).toHaveAttribute("href", "https://torob.com/sell/register/");
  await expect(torob.getByTestId("torob-register")).toHaveAttribute("target", "_blank");

  const noToken = await request.post(`${origin}/torob_api/v3/products`, { headers: { host: `${s.label}.localhost:${PORT}`, "content-type": "application/json" }, data: { page: 1, sort: "date_added_desc" } });
  expect(noToken.status()).toBe(401);
  expect(await noToken.json()).toEqual({ error: "invalid torob token (missing)" });
  expect(noToken.headers()["cache-control"]).toContain("no-store");

  const forged = await request.post(`${origin}/torob_api/v3/products`, {
    headers: { host: `${s.label}.localhost:${PORT}`, "content-type": "application/json", "x-torob-token": "eyJhbGciOiJFZERTQSJ9.eyJhdWQiOiJ4In0.AAAA" },
    data: { page: 1, sort: "date_added_desc" },
  });
  expect(forged.status()).toBe(401);

  expect((await request.get(`${origin}/torob_api/v3/products`, { headers: { host: `${s.label}.localhost:${PORT}` } })).status()).toBe(404);

  await torob.getByRole("button", { name: "قطع اتصال" }).click();
  await page.getByTestId("channel-confirm").click();
  await expect(torob.getByText("وصل نیست")).toBeVisible();
  expect(await home()).not.toContain(TAG);
});
