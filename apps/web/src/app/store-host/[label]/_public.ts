import { cache } from "react";
import { headers } from "next/headers";
import { getAppEnv } from "@/lib/env";
import { normalizeHostHeader, resolveHost } from "@store-builder/shared/lib/hostname";
import { customLookupName } from "@store-builder/shared/modules/domains/custom-domain";
import { mediaPublicUrl } from "@/lib/media-url";
import { canonicalStoreUrl } from "@/lib/store-url";
import { getPublicStore, labelForCustomHost } from "@/gateway/public";
import type { LiveStoreDto } from "@store-builder/shared/dto/index";
import type { StorefrontData } from "@store-builder/shared/templates/storefront-data";

/**
 * What every public store route needs, in one place: the same host check, the same live-version lookup and the same
 * image-URL rule, so the page, its metadata, its structured data, `robots.txt` and `sitemap.xml` can never disagree.
 * Reads only published data (the API's public endpoint over Domain, the Store pointer and StoreVersion) and only the raw Host header (never forwarded-host headers).
 */

/**
 * The store label the raw Host header names: `<label>.<root>`, or a VERIFIED custom domain of that store (D-DOMAINS, looked up through
 * the API like the proxy does). Null when the request is not on a store's host. Never read from the path or forwarded headers.
 */
async function rawHostLabel(): Promise<string | null> {
  const raw = (await headers()).get("host");
  const root = getAppEnv().APP_ROOT_DOMAIN;
  const host = resolveHost(raw, root);
  if (host.kind === "store") return host.subdomain;
  if (host.kind !== "unknown") return null;
  const normalized = normalizeHostHeader(raw);
  const name = normalized ? customLookupName(normalized, root) : null;
  return name ? labelForCustomHost(name).catch(() => null) : null;
}

/** The raw Host header must name exactly this label (the proxy rewrote into this namespace, but nothing trusts that). */
export async function hostNamesLabel(label: string): Promise<boolean> {
  return (await rawHostLabel()) === label;
}

export interface PublicStore {
  live: LiveStoreDto;
  data: StorefrontData;
  /** Sales channels the merchant connected (e.g. "torob"). */
  channels: string[];
  /** The store's canonical origin: its verified custom domain, else `<protocol>://<label>.<APP_ROOT_DOMAIN>` (D-DOMAINS). */
  baseUrl: string;
}

/** The live, valid published store of this label, or null (all unavailable cases look the same). Deduplicated per request. */
export const loadPublicStore = cache(async (label: string): Promise<PublicStore | null> => {
  const found = await getPublicStore(label);
  if (!found) return null;
  return { live: found.live, data: found.data, channels: found.channels ?? [], baseUrl: await canonicalStoreUrl(label) };
});

/** An unconfigured/invalid storage URL must never break a public page: images fall back to placeholders. */
export function safeMediaUrl(key: string): string | null {
  try {
    return mediaPublicUrl(key);
  } catch {
    return null;
  }
}

/** The one neutral answer for everything unavailable on a store host. */
export const neutralNotFound = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

/** The store label of the raw Host header (its subdomain or verified custom domain), or null when the request is not on a store host. */
export function storeHostLabel(): Promise<string | null> {
  return rawHostLabel();
}
