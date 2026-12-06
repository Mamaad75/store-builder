import { createLiveStore, apiSignUp } from "./commerce";
import { expect, test } from "./helpers";

/**
 * Torob: every store page carries the platform's generator tag (Torob recognises the platform's stores by it), and the store's own host
 * answers Torob's product API path. Only Torob can sign a valid token, so here the path must answer Torob's 401 in Torob's format; the
 * product list itself is covered by the API's DB tests with a test key.
 */
const PORT = 3100;

test("store pages carry <meta name=generator> with the platform's domain; /torob_api/v3/products is Torob's API on the store's host", async ({ page, request }) => {
  await apiSignUp(page);
  const s = await createLiveStore(page);
  const origin = `http://localhost:${PORT}`; // the store is chosen by the Host header, as Caddy passes it

  const html = await (await request.get(`${origin}/`, { headers: { host: `${s.label}.localhost:${PORT}` } })).text();
  expect(html).toContain('<meta name="generator" content="localhost"/>');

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
});
