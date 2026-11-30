import type { PublicStoreDto } from "@store-builder/shared/dto/index";
import { callApi } from "@/lib/api-client";

/**
 * Cookie-less reads of PUBLISHED stores. Kept free of `next/headers` so the proxy (which runs before every request) can use it.
 * `null` for 404 (every unavailable case looks the same); any other unexpected answer throws.
 */
export class PublicApiError extends Error {
  constructor(readonly status: number) {
    super(`API answered ${status}`);
    this.name = "PublicApiError";
  }
}

async function publicGet<T>(path: string, query?: Record<string, string | undefined>): Promise<T | null> {
  const r = await callApi<T>("GET", path, { query });
  if (r.status === 404) return null;
  if (r.status < 200 || r.status >= 300) throw new PublicApiError(r.status);
  return r.body;
}

export const getPublicStore = (label: string) => publicGet<PublicStoreDto>(`/api/public/stores/${encodeURIComponent(label)}`);

/** Where a historical product slug now lives in the live version, or null. */
export async function resolveProductRedirect(label: string, slug: string): Promise<string | null> {
  const r = await publicGet<{ to: string }>(`/api/public/stores/${encodeURIComponent(label)}/product-redirect`, { slug });
  return r?.to ?? null;
}

/** Custom domains (D-DOMAINS): a small per-process cache in front of the API's host lookups (the API caches as well). */
const hostCache = new Map<string, { at: number; value: string | null }>();
const HOST_TTL_MS = 30_000;
async function cachedHost(key: string, load: () => Promise<string | null>): Promise<string | null> {
  const hit = hostCache.get(key);
  if (hit && Date.now() - hit.at < HOST_TTL_MS) return hit.value;
  const value = await load();
  if (hostCache.size >= 5000) hostCache.delete(hostCache.keys().next().value!);
  hostCache.set(key, { at: Date.now(), value });
  return value;
}

/** The store label behind a VERIFIED custom domain, or null. Throws when the API cannot answer (the caller answers 404). */
export const labelForCustomHost = (host: string) =>
  cachedHost(`h:${host}`, async () => (await publicGet<{ label: string }>(`/api/public/hosts/${encodeURIComponent(host)}`))?.label ?? null);

/** Where the store's shoppers should be: its verified custom domain, else its subdomain host. Throws when the API cannot answer. */
export const canonicalHostOf = (label: string) =>
  cachedHost(`l:${label}`, async () => (await publicGet<{ host: string }>(`/api/public/stores/${encodeURIComponent(label)}/canonical-host`))?.host ?? null);
