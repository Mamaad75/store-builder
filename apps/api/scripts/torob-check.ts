import { generateKeyPairSync, sign } from "node:crypto";
import { createStoreHosts } from "../src/modules/domains/domains.api.js";
import { loadPublishedSnapshot, resolveLiveStore } from "../src/modules/publishing/publishing.api.js";
import { createTorobFeedService } from "../src/modules/torob/torob.api.js";
import { connectedChannels } from "../src/modules/channels/channels.api.js";
import { db } from "../src/lib/db.js";
import { bootstrapJob } from "./bootstrap.js";

bootstrapJob({ storage: true });

/**
 * `pnpm torob:check <subdomain-label>`: what Torob receives from one store's product API, from the server itself. It runs the SAME path
 * as a real request (a token is made with a throw-away key, checked, then the published products are read), prints the first items and
 * lists what keeps a product off Torob (no image, an image under 600 px, a free available product). Read-only; prints no secrets.
 */
async function main() {
  const label = (process.argv[2] ?? "").trim().toLowerCase();
  const root = process.env.APP_ROOT_DOMAIN?.trim();
  if (!label || !/^[a-z0-9-]{1,63}$/.test(label) || !root) {
    console.error("usage: pnpm torob:check <subdomain-label>   (the store's subdomain, e.g. koorowshcoffee; APP_ROOT_DOMAIN must be set)");
    process.exitCode = 1;
    return;
  }
  const protocol = process.env.APP_PROTOCOL === "http" ? "http" : "https";
  const hosts = createStoreHosts({ rootDomain: root, protocol });
  const origin = await hosts.canonicalOrigin(label);
  const host = origin.replace(/^https?:\/\//, "");

  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const feed = createTorobFeedService(hosts, publicKey.export({ type: "spki", format: "pem" }).toString());
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const head = `${b64({ alg: "EdDSA", typ: "JWT", v: 1 })}.${b64({ aud: host, exp: now + 120, nbf: now - 10 })}`;
  const token = `${head}.${sign(null, Buffer.from(head), privateKey).toString("base64url")}`;

  const r = await feed.products(label, token, { page: 1, sort: "date_updated_desc" });
  if (r.status !== 200 || !("products" in r.body)) {
    console.log(JSON.stringify({ ok: false, status: r.status, body: r.body }, null, 2));
    process.exitCode = 2;
    return;
  }
  const body = r.body;
  const live0 = await resolveLiveStore(label);
  if (live0 && !(await connectedChannels(live0.storeId)).includes("torob")) {
    console.log("Torob is NOT connected for this store: Torob receives an empty list and the pages have no generator tag. Connect it in the panel: «کانال‌های فروش» → «اتصال به ترب».");
  }
  console.log(`Torob API address of this store: ${origin}/torob_api/v3/products`);
  console.log(`Generator tag value: ${root.replace(/:\d+$/, "")}`);
  console.log(`Items Torob receives: ${body.total} (pages of 100: ${body.max_pages})`);

  // what keeps products off Torob, from the published data itself (image sizes are in the snapshot)
  const live = await resolveLiveStore(label);
  const data = live ? await loadPublishedSnapshot(live.versionId) : null;
  if (!data) {
    console.log("The store is not live (not published, suspended or unknown subdomain): Torob receives an empty list.");
    return;
  }
  const noImage = data.products.filter((p) => !p.image).map((p) => p.name);
  const small = data.products.filter((p) => p.image && (p.image.width < 600 || p.image.height < 600)).map((p) => `${p.name} (${p.image!.width}x${p.image!.height})`);
  const free = body.products.filter((p) => p.availability && p.current_price === 0).map((p) => p.title);
  const show = (title: string, list: string[]) => console.log(`${title}: ${list.length}${list.length ? `\n  - ${list.slice(0, 15).join("\n  - ")}${list.length > 15 ? `\n  … and ${list.length - 15} more` : ""}` : ""}`);
  show("Products WITHOUT an image (Torob does not show them)", noImage);
  show("Products whose main image is under 600x600 (Torob does not show them)", small);
  show("Available products with price 0 (shown as FREE on Torob)", free);
  console.log("\nFirst 3 items exactly as Torob receives them:");
  console.log(JSON.stringify(body.products.slice(0, 3), null, 2));
}

main()
  .catch((e: unknown) => {
    console.error(e instanceof Error ? `${e.name}: ${e.message}` : "torob check failed");
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
